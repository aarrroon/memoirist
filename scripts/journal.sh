#!/usr/bin/env bash
# Your real journal: a second, separate memoirist that you use every day while you keep building the app.
# docs/DEVELOPMENT.md §8 explains it. In short:
#
#   - It runs a COMMIT, never your working tree. `start` checks out the commit (HEAD by default) into a git
#     worktree in .journal/src and builds it there, so an uncommitted migration can't reach your real data.
#   - It has its own Docker project (memoirist-journal): its own containers, volumes and ports. Running
#     `docker compose down -v` for the dev stack can't touch it.
#   - Every `start` backs up the journal before the backend starts, which is the only moment Flyway can
#     change the schema. The last 30 backups are kept.
#
# Usage (Git Bash, from anywhere in the repo):
#   scripts/journal.sh start [commit]   back up, build the commit (default HEAD), run it at http://localhost:5174
#   scripts/journal.sh stop             stop the journal's app and containers (keeps all data)
#   scripts/journal.sh backup [label]   back up now
#   scripts/journal.sh list             list backups
#   scripts/journal.sh restore <name>   replace the journal with a backup (backs up the current state first)
#   scripts/journal.sh status           which migrations this journal has run, and how much is in it
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# Each can be changed from the environment, for example to rehearse a restore in a throwaway project.
PROJECT="${JOURNAL_PROJECT:-memoirist-journal}"
PG_PORT="${JOURNAL_PG_PORT:-5433}"
S3_PORT="${JOURNAL_S3_PORT:-8334}"
FILER_PORT="${JOURNAL_FILER_PORT:-8889}"
API_PORT="${JOURNAL_API_PORT:-8081}"
WEB_PORT="${JOURNAL_WEB_PORT:-5174}"
BACKUP_DIR="${MEMOIRIST_BACKUP_DIR:-$HOME/memoirist-backups}"
KEEP="${JOURNAL_KEEP_BACKUPS:-30}"
WORK="$REPO_ROOT/.journal"
SRC="$WORK/src"
# A backup folder is named <date>_<time>_<label>, so names sort oldest first and pruning can never match anything else.
BACKUP_NAME_RE='^[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{6}_[A-Za-z0-9-]+$'

say() { printf '%s\n' "$*"; }
die() { printf 'journal: %s\n' "$*" >&2; exit 1; }

# docker compose for the journal project. MSYS_NO_PATHCONV stops Git Bash from rewriting container paths such
# as /data into C:/Program Files/Git/data on the way to docker.exe; running from the repo root finds the file.
compose() {
    (cd "$REPO_ROOT" && MSYS_NO_PATHCONV=1 POSTGRES_HOST_PORT="$PG_PORT" S3_HOST_PORT="$S3_PORT" \
        FILER_HOST_PORT="$FILER_PORT" docker compose -p "$PROJECT" "$@")
}

# One SQL statement against the journal's database, unaligned output with no headers.
sql() { compose exec -T postgres psql -v ON_ERROR_STOP=1 -At -c "$1"; }

db_name() { compose exec -T postgres printenv PGDATABASE | tr -d '\r'; }

# True once Flyway has run at least once, i.e. there is something worth backing up.
has_schema() { [[ "$(sql "SELECT to_regclass('public.flyway_schema_history') IS NOT NULL" | tr -d '\r')" == t ]]; }

api_up() { curl -fsS -o /dev/null "http://localhost:$API_PORT/actuator/health" 2>/dev/null; }

# Ends whatever Windows process listens on a port. Killing by port works for java.exe and node.exe, which
# Git Bash's own `kill` doesn't always reach.
stop_port() {
    local pids
    pids="$(netstat -ano | tr -d '\r' | awk -v p=":$1" '$1 == "TCP" && $4 == "LISTENING" && substr($2, length($2) - length(p) + 1) == p { print $5 }' | sort -u)"
    for pid in $pids; do taskkill //F //PID "$pid" >/dev/null 2>&1 || true; done
}

up() { compose up -d --wait >/dev/null 2>&1 || die "the journal's containers didn't become healthy (is Docker Desktop running?)"; }

# --- backup ----------------------------------------------------------------------------------------------------

# Fills one folder. Each step ends in `|| return 1`, because `set -e` is switched off inside a function that is
# called as an `if` condition.
write_backup() {
    local dir="$1"
    # 1. The database first, then the files: every photo the dump refers to was stored before the dump began.
    #    --format=custom is pg_dump's compressed archive; pg_restore reads it back.
    compose exec -T postgres pg_dump --format=custom >"$dir/journal.dump" || return 1
    compose exec -T postgres pg_restore --list <"$dir/journal.dump" >/dev/null || return 1
    # 2. Photos and voice notes: SeaweedFS's whole data folder, as one archive.
    compose exec -T seaweedfs tar -czf - -C /data . >"$dir/media.tar.gz" || return 1
    # --force-local: GNU tar would read the C: of a Windows path as the name of a remote machine.
    tar --force-local -tzf "$dir/media.tar.gz" >/dev/null || return 1
    # 3. What's inside, in words, so you can choose a backup without restoring it.
    {
        say "Backed up:  $(date '+%Y-%m-%d %H:%M:%S %Z')"
        say "Journal ran: $(cat "$WORK/built" 2>/dev/null || say unknown)"
        say "Entries:    $(sql 'SELECT count(*) FROM entries WHERE deleted_at IS NULL' | tr -d '\r')"
        say "Media:      $(sql 'SELECT count(*) FROM media' | tr -d '\r')"
        say "Migrations: $(sql "SELECT string_agg(coalesce(version, 'R') || ' ' || description, ', ' ORDER BY installed_rank) FROM flyway_schema_history WHERE success" | tr -d '\r')"
    } >"$dir/manifest.txt" || return 1
}

backup() {
    local label="${1:-manual}" prune_after="${2:-prune}"
    [[ "$label" =~ ^[A-Za-z0-9-]+$ ]] || die "a backup label may hold only letters, digits and dashes"
    up
    if ! has_schema; then
        say "The journal is empty (Flyway hasn't run yet), so there's nothing to back up."
        return 0
    fi
    mkdir -p "$BACKUP_DIR"
    local name dir tmp
    name="$(date +%Y-%m-%d_%H%M%S)_$label"
    dir="$BACKUP_DIR/$name"
    tmp="$dir.partial"
    mkdir "$tmp"
    if ! write_backup "$tmp"; then
        rm -rf "$tmp"
        die "the backup failed, and nothing was kept"
    fi
    mv "$tmp" "$dir"
    say "Backed up to $dir ($(du -sh "$dir" | cut -f1))"
    if [[ "$prune_after" == prune ]]; then prune; fi
}

# Keeps the newest $KEEP backups. Only folders whose names match BACKUP_NAME_RE are ever counted or deleted.
prune() {
    local names count
    names="$(ls -1 "$BACKUP_DIR" | grep -E "$BACKUP_NAME_RE" | sort || true)"
    count="$(printf '%s' "$names" | grep -c . || true)"
    if ((count > KEEP)); then
        printf '%s\n' "$names" | head -n $((count - KEEP)) | while read -r old; do
            rm -rf "${BACKUP_DIR:?}/$old"
            say "Removed the old backup $old"
        done
    fi
}

list() {
    [[ -d "$BACKUP_DIR" ]] || { say "No backups yet ($BACKUP_DIR doesn't exist)."; return 0; }
    local found=0
    while read -r name; do
        [[ -n "$name" ]] || continue
        found=1
        say "$name  ($(du -sh "$BACKUP_DIR/$name" | cut -f1), $(grep '^Entries:' "$BACKUP_DIR/$name/manifest.txt" | tr -s ' '))"
    done < <(ls -1 "$BACKUP_DIR" | grep -E "$BACKUP_NAME_RE" | sort -r || true)
    ((found)) || say "No backups yet in $BACKUP_DIR."
}

# --- restore ---------------------------------------------------------------------------------------------------

restore() {
    local name="${1:-}"
    [[ -n "$name" ]] || die "name a backup: scripts/journal.sh restore <name> (scripts/journal.sh list shows them)"
    local dir="$BACKUP_DIR/$name"
    [[ -f "$dir/journal.dump" && -f "$dir/media.tar.gz" ]] || die "$dir isn't a complete backup"
    api_up && die "the journal is running; stop it first (scripts/journal.sh stop)"

    say "This replaces everything in the journal with the backup $name:"
    sed 's/^/  /' "$dir/manifest.txt"
    say "The journal as it is now is backed up first, so you can undo this."
    local answer
    read -r -p "Type restore to continue: " answer
    [[ "$answer" == restore ]] || die "nothing was changed"

    up
    # No pruning here: with 30 backups kept, it would delete the oldest, which may be the one being restored.
    backup pre-restore keep

    local db
    db="$(db_name)"
    # A fresh, empty database, then the dump. --force ends any connection that's still open.
    compose exec -T postgres dropdb --force --if-exists --maintenance-db=postgres "$db"
    compose exec -T postgres createdb --maintenance-db=postgres "$db"
    compose exec -T postgres pg_restore --exit-on-error --dbname="$db" <"$dir/journal.dump"

    # SeaweedFS must be stopped while its folder is replaced, so the files go in through a one-off container
    # that mounts the same volume.
    compose stop seaweedfs >/dev/null 2>&1
    compose run --rm --no-deps -T --quiet-pull --entrypoint sh seaweedfs \
        -c 'find /data -mindepth 1 -delete && tar -xzf - -C /data' <"$dir/media.tar.gz" 2>/dev/null \
        || die "the files couldn't be restored; the database was. Run the restore again"
    up
    say "Restored $name. Start the journal with scripts/journal.sh start: Flyway will apply any migration newer than the backup."
}

# --- status ----------------------------------------------------------------------------------------------------

status() {
    up
    if ! has_schema; then
        say "The journal is empty: Flyway hasn't run yet. The first scripts/journal.sh start creates the tables."
        return 0
    fi
    say "Migrations this journal has run (Flyway's flyway_schema_history table):"
    # TODO(human) PRACTICE: Write the query that lists every migration this database has run, in the order Flyway ran
    #   them: the version (repeatable ones have none), the description, the day it ran, and whether it succeeded.
    # Hint: Flyway records one row per migration in flyway_schema_history; look at its columns with
    #   `docker compose -p memoirist-journal exec postgres psql -c '\d flyway_schema_history'`. Order by the column
    #   Flyway itself uses, not by version: a repeatable migration (R__) has a null version.
    # ┌── ANSWER ▼ (delete or fold this block, write your own, then compare) ──
    local history_sql="SELECT installed_rank, coalesce(version, 'R') AS version, description, installed_on::date, success
                       FROM flyway_schema_history ORDER BY installed_rank"
    # └── END ANSWER ▲ ──
    compose exec -T postgres psql -v ON_ERROR_STOP=1 -c "$history_sql"
    say "Entries: $(sql 'SELECT count(*) FROM entries WHERE deleted_at IS NULL' | tr -d '\r'), media: $(sql 'SELECT count(*) FROM media' | tr -d '\r')"
    say "Built from: $(cat "$WORK/built" 2>/dev/null || say 'nothing yet')"
}

# --- start and stop --------------------------------------------------------------------------------------------

# Checks out one commit into .journal/src and builds it, unless that commit is already built.
build() {
    local sha="$1"
    if [[ ! -d "$SRC" ]]; then
        say "Making the journal's own checkout in .journal/src (first time only)..."
        git -C "$REPO_ROOT" worktree add --quiet --detach "$SRC" "$sha"
    else
        git -C "$SRC" checkout --quiet --detach "$sha"
    fi
    if [[ "$(cat "$WORK/built" 2>/dev/null)" == "$sha" ]]; then
        say "Commit ${sha:0:7} is already built."
        return 0
    fi
    say "Building the backend at ${sha:0:7}..."
    (cd "$SRC/backend" && ./gradlew --quiet bootJar) || die "the backend didn't build at ${sha:0:7}; the journal wasn't started"
    say "Building the frontend at ${sha:0:7}..."
    local lock
    lock="$(git -C "$SRC" rev-parse HEAD:frontend/package-lock.json)"
    if [[ ! -d "$SRC/frontend/node_modules" || "$(cat "$WORK/npm-lock" 2>/dev/null)" != "$lock" ]]; then
        (cd "$SRC/frontend" && npm ci --silent) || die "npm ci failed at ${sha:0:7}"
        printf '%s\n' "$lock" >"$WORK/npm-lock"
    fi
    (cd "$SRC/frontend" && npm run --silent build >/dev/null) || die "the frontend didn't build at ${sha:0:7}; the journal wasn't started"
    printf '%s\n' "$sha" >"$WORK/built"
}

start() {
    local ref="${1:-HEAD}" sha
    sha="$(git -C "$REPO_ROOT" rev-parse --verify --quiet "$ref^{commit}")" || die "$ref isn't a commit"
    api_up && die "the journal is already running at http://localhost:$WEB_PORT"
    if [[ -n "$(git -C "$REPO_ROOT" status --porcelain)" ]]; then
        say "Note: you have uncommitted changes. The journal runs commit ${sha:0:7} without them."
    fi
    mkdir -p "$WORK"
    up
    # Before the build, so a failed build still leaves today's backup. Flyway runs only when the backend starts.
    backup "before-${sha:0:7}"
    build "$sha"

    local jar
    jar="$(ls "$SRC"/backend/build/libs/*.jar | grep -v -- '-plain\.jar$' | head -n 1)"
    say "Starting the journal's backend on :$API_PORT (log: .journal/backend.log)..."
    # From backend/, so the `local` profile finds ../.env, the repo's one. The arguments point it at the journal's
    # own database and storage; sample content stays off whatever .env says.
    (cd "$REPO_ROOT/backend" && exec java -jar "$jar" \
        --spring.profiles.active=local \
        --server.port="$API_PORT" \
        --spring.datasource.url="jdbc:postgresql://localhost:$PG_PORT/$(db_name)" \
        --storage.endpoint="http://localhost:$S3_PORT" \
        --storage.public-endpoint="http://localhost:$S3_PORT" \
        --memoirist.sample-content=false) >"$WORK/backend.log" 2>&1 &
    local backend_pid=$!
    trap 'stop_port "$API_PORT"; stop_port "$WEB_PORT"' EXIT

    local tries=0
    until api_up; do
        if ! kill -0 "$backend_pid" 2>/dev/null; then
            tail -n 30 "$WORK/backend.log" >&2
            die "the backend stopped while starting (above: the end of .journal/backend.log). If Flyway refused a migration, see docs/DEVELOPMENT.md §8"
        fi
        ((++tries > 90)) && die "the backend didn't answer within 3 minutes (see .journal/backend.log)"
        sleep 2
    done

    say ""
    say "Your journal opens at http://localhost:$WEB_PORT in a moment (commit ${sha:0:7}). Press Ctrl+C here to stop it."
    (cd "$SRC/frontend" && JOURNAL_WEB_PORT="$WEB_PORT" JOURNAL_API_URL="http://localhost:$API_PORT" \
        npx vite preview --config "$REPO_ROOT/scripts/journal-preview.config.mjs" --logLevel warn) || true
}

stop() {
    stop_port "$WEB_PORT"
    stop_port "$API_PORT"
    compose stop >/dev/null 2>&1
    say "The journal is stopped. Its data stays in the $PROJECT volumes."
}

case "${1:-}" in
    start) start "${2:-}" ;;
    stop) stop ;;
    backup) backup "${2:-}" ;;
    list) list ;;
    restore) restore "${2:-}" ;;
    status) status ;;
    *) sed -n '12,18p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 1 ;;
esac
