# Developing memoirist

> Setup and day-to-day commands for working on memoirist. For what the app is, see the [README](../README.md). For how it's built, see [TECH_STACK.md](TECH_STACK.md).
>
> **Status:** `docker-compose.yml` (task 1.3) and the backend project (`backend/`, tasks 2.1 to 2.6) exist. The backend reads its configuration (`local` and `test` profiles), creates the Phase 1 tables and the dev user in Postgres when it starts, knows who is calling (the dev-user header, task 2.5), answers every error in one RFC 9457 problem shape (task 2.6), answers its health check and serves the whole Phase 1 API (Sprint 3). A GitHub Actions workflow (`.github/workflows/ci.yml`, task 2.7) builds and tests it on every push to `main` or a `phase-*` branch and on every pull request (see [Continuous integration](#continuous-integration-task-27)). The frontend project (`frontend/`, task 4.1) exists: it builds, lints, type-checks and tests, and its starter page shows the design tokens and greets the dev user through the typed API client (task 4.2); the screens come with the rest of Sprint 4. Each section says which sprint task creates what it describes. Commands marked with a task number work once that task is done.

## Quick start

Everyday commands are npm scripts in the root `package.json`. Run them from the repo root in any terminal (PowerShell, Cursor's terminal or Git Bash). The repo uses **npm**, not yarn: the frontend's lock file is `package-lock.json`.

| To… | Run | Notes |
|---|---|---|
| Write in your real journal | `npm start` | http://localhost:5174. Ctrl+C stops it. Backs up first (§8) |
| Stop the journal and its containers | `npm stop` | Data stays |
| Back up, list, restore, check the journal | `npm run journal:backup`, `journal:list`, `journal:restore -- <name>`, `journal:status` | §8 |
| Start the dev data services | `npm run dev:services` | `docker compose up -d` |
| Run the dev API | `npm run dev:api` | :8080, `local` profile |
| Run the dev frontend | `npm run dev:web` | http://localhost:5173, for building, never for real entries |
| Run the tests | `npm run test:api`, `npm run test:web` | Docker must be running for the API tests |

`npm run` with no name lists them all. The sections below give the full commands behind each one.

## 1. Prerequisites

| Tool | Version | Check | Notes |
|---|---|---|---|
| Git (with Git Bash on Windows) | any recent | `git --version` | Run every command here in Git Bash |
| Docker Desktop | recent | `docker info` | Must be **running** for Compose and for backend tests (Testcontainers) |
| JDK | 25 | `java -version` | For example Eclipse Temurin 25 (`winget install EclipseAdoptium.Temurin.25.JDK`). Make sure `java` is on `PATH` |
| Node.js | 22.22.2+, 24.15.0+ or 26+ | `node -v` | npm comes with it. jsdom needs these versions (not 25), and `npm ci` refuses others (`engine-strict`) |
| Editor | — | — | IntelliJ IDEA (backend) and/or VS Code |
| Claude Code | latest | — | Optional, but the repo is set up for it (section 6) |

You don't need to install Gradle: the project ships the Gradle wrapper (`backend/gradlew`). The first `./gradlew` command downloads Gradle itself, checks it against the SHA-256 in `gradle/wrapper/gradle-wrapper.properties`, and then downloads the dependencies, so allow a few minutes. Gradle compiles and tests on JDK 25 (a Gradle toolchain), but the wrapper itself starts with `$JAVA_HOME`, or with `java` on `PATH` when `JAVA_HOME` isn't set (section 7).

## 2. First-time setup

```bash
git clone <repo-url> memoirist
cd memoirist
cp .env.example .env              # local-only values; never commit .env
docker compose up -d              # task 1.3: Postgres + SeaweedFS
docker compose ps                 # both services should be "healthy"
```

Then, once the apps exist:

```bash
cd backend && ./gradlew bootRun --args='--spring.profiles.active=local'   # task 2.1
cd frontend && npm ci && npm run dev                                       # task 4.1
```

Open http://localhost:5173. In Phase 1 there's no login; you're the seeded dev user automatically.

**Spotify search is optional.** Soundtracks pasted as Spotify links work with nothing set up. To turn on search, create an app at https://developer.spotify.com/dashboard (any name; no redirect URI is needed, because the server uses the client credentials flow and no Spotify user logs in), copy its *Client ID* and *Client secret* into `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` in `.env`, and restart the backend. Spotify gives new apps a small quota and the developer account must keep Spotify Premium (D-35); without the settings, or when Spotify says no, `POST /api/v1/music/search` answers `503 music-search-unavailable` and the app offers paste-a-link instead. The tests never use the settings.

## 3. Services and ports

| Service | URL | Notes |
|---|---|---|
| Frontend (Vite) | http://localhost:5173 | Proxies `/api` to the backend, so there's no CORS locally |
| Backend API | http://localhost:8080/api/v1 | |
| Swagger UI | http://localhost:8080/swagger-ui.html | Try every endpoint in the browser |
| OpenAPI JSON | http://localhost:8080/v3/api-docs | Source for `npm run gen:api` |
| Health | http://localhost:8080/actuator/health | Should say `UP` |
| Postgres | `localhost:5432`, database `memoirist` | Credentials in `.env`. `docker compose exec postgres psql` opens a SQL shell. The tables appear when the backend first starts (Flyway, task 2.3) |
| SeaweedFS S3 | http://localhost:8333 | Bucket `memoirist-media`, created at backend startup. Requests must be signed with the `.env` keys; unsigned ones get `403` |
| SeaweedFS file browser | http://localhost:8888 | See uploaded files. It has **no login**: anyone who can reach it can read, add and delete files |

Compose publishes Postgres and SeaweedFS on `127.0.0.1` only, so other machines on your network can't reach them. That matters most for the file browser.

## 4. Everyday commands

### Data services (task 1.3)
```bash
docker compose up -d          # start; both are "healthy" in docker compose ps within about 10 seconds
docker compose ps             # status
docker compose exec postgres psql   # SQL shell in the memoirist database (\q to quit)
docker compose logs -f        # follow logs (Ctrl+C to stop following)
docker compose stop           # stop, keeping data (SeaweedFS takes about 17 seconds to stop cleanly)
docker compose down -v        # DELETE all local data (database and uploads)
```

- Data lives in two named volumes, `memoirist_postgres-data` and `memoirist_seaweedfs-data`, so it survives `stop`, restarts and recreated containers. Only `down -v` deletes it.
- The services don't restart on their own (no restart policy): after a reboot or a Docker Desktop restart, run `docker compose up -d` again.
- SeaweedFS's image tag is pinned; [DECISIONS.md D-03](DECISIONS.md#d-03-object-storage-seaweedfs-locally-cloudflare-r2-in-production) (Version) names it and says why. When it starts, its log prints the S3 access key ID, never the secret key; trim that line before you share its logs.

### Backend (tasks 2.1 and 2.2)
```bash
cd backend
./gradlew bootRun --args='--spring.profiles.active=local'   # run the API
./gradlew test                                              # all tests (Docker must be running)
./gradlew test --tests '*EntryServiceTest'                  # one test class
./gradlew spotlessApply                                     # format Java
./gradlew build                                             # compile, format check, test
```

- `bootRun` with the `local` profile reads `../.env`, so run it from `backend/`. It's ready when the log says `Started MemoiristApplication` (about 20 seconds); then http://localhost:8080/actuator/health says `UP`. Stop it with Ctrl+C.
- Settings come from several places. From highest to lowest: command-line arguments, Java system properties (`-D`), the OS environment, `.env`, then the profile file (`application-local.yml`) and `application.yml`. So `STORAGE_PRESIGN_TTL=PT30M ./gradlew bootRun ...` overrides `.env` for one run without editing it. [TECH_STACK §2](TECH_STACK.md#profiles) says which file holds what.
- On start, Flyway applies the migrations in `src/main/resources/db/migration/` and, in the `local` and `test` profiles, the dev-user seed in `db/seed-local/` (task 2.3). To see what it did: `docker compose exec -T postgres psql -c 'select version, description, script, success from flyway_schema_history'`. The seed's row has an empty `version`, because a repeatable migration has none. A second start logs `Schema "public" is up to date`.
- **Who you are (task 2.5):** in the `local` and `test` profiles every request is the seeded dev user. To act as another user, send `X-Dev-User-Id: <uuid>` (8-4-4-4-12 hexadecimal digits, sent once); anything else, even an empty value, is `400 malformed-request`. In any other profile the header does nothing. Try it on `/users/me` (task 3.2): `curl http://localhost:8080/api/v1/users/me` is the dev user; with a header naming nobody it's `404`, and with `X-Dev-User-Id: nope` it's `400`. `curl -X PATCH http://localhost:8080/api/v1/users/me -H 'Content-Type: application/json' -d '{"timezone":"Australia/Sydney"}'` changes the dev user in your local database (put it back the same way). [API_CONTRACT.md](API_CONTRACT.md#who-is-the-current-user) has the rules.
- **Eras (task 3.3):** `curl -X POST http://localhost:8080/api/v1/eras -H 'Content-Type: application/json' -d '{"title":"Uni Days","startDate":"2025-02-24"}'` creates an Era for the dev user in your local database; `curl http://localhost:8080/api/v1/eras` lists them and `curl http://localhost:8080/api/v1/eras/<id>` shows the weeks its dates overlap, with their entry counts. Delete it again with `curl -X DELETE http://localhost:8080/api/v1/eras/<id>`. [API_CONTRACT.md](API_CONTRACT.md#eras-tag-eras) has the rules.
- **Templates (task 3.4):** `curl -X POST http://localhost:8080/api/v1/templates -H 'Content-Type: application/json' -d '{"name":"Trip day","contentJson":{"type":"doc","content":[{"type":"heading","attrs":{"level":2},"content":[{"type":"text","text":"Best moment"}]}]}}'` (a template is a TipTap document since task 4.29) creates a template for the dev user in your local database; `curl http://localhost:8080/api/v1/templates` lists them by name and `curl http://localhost:8080/api/v1/templates/<id>` shows one. Delete it again with `curl -X DELETE http://localhost:8080/api/v1/templates/<id>`; entries that started from it keep their content. [API_CONTRACT.md](API_CONTRACT.md#templates-tag-templates) has the rules.
- **Entries (task 3.5):** `curl -X POST http://localhost:8080/api/v1/entries -H 'Content-Type: application/json' -d '{"title":"Hello"}'` creates an entry for today for the dev user in your local database and files it in this week; `curl http://localhost:8080/api/v1/entries/<id>` reads it. Seal it with `curl -X POST http://localhost:8080/api/v1/entries/<id>/seal -H 'Content-Type: application/json' -d '{"unlockDate":"2027-01-01T00:00:00Z"}'` and read it again: it is redacted (`isLocked: true`, nothing private). `curl -X DELETE http://localhost:8080/api/v1/entries/<id>` moves it to Recently deleted. [API_CONTRACT.md](API_CONTRACT.md#entries-tag-entries) has the rules, including what a `PUT` needs (`version`, `entryDate` and, since task 3.8, `tagIds`).
- **The entry list (task 3.9):** `curl 'http://localhost:8080/api/v1/entries?size=10'` lists the dev user's entries newest memory date first, one short row each (title, preview line, photo and voice note counts, tags; no caption, no photo URLs). A sealed entry is a locked row with nothing private in it. Add `&tagId=<tag id>` to see only the open entries with that tag (sealed ones are neither listed nor counted); a tag that isn't yours is `404`, and `size` over 100 is `400`. [API_CONTRACT.md](API_CONTRACT.md#entries-tag-entries) ("The list") has the rules.
- **The Opened strip (task 3.10):** `curl http://localhost:8080/api/v1/entries/opened` lists the dev user's Loot Drops that have opened and not been marked seen (an array of the same short rows, the one that opened most recently first, at most 20; `[]` when there is none). To try it, create an entry, seal it for a minute ahead (`curl -X POST http://localhost:8080/api/v1/entries/<id>/seal -H 'Content-Type: application/json' -d '{"unlockDate":"<a UTC time 70 seconds from now>"}'`), wait, then call the strip. `curl -X POST http://localhost:8080/api/v1/entries/<id>/mark-seen` (`204`, safe to repeat) takes it out again, and sealing it again brings it back when it reopens. Marking seen does not change the entry's `version` or `updatedAt`. [API_CONTRACT.md](API_CONTRACT.md#entries-tag-entries) ("The Opened strip") has the rules.
- **Recently deleted (task 3.11):** `curl http://localhost:8080/api/v1/entries/deleted` lists the dev user's deleted entries, the one deleted most recently first, each short row with a `deletedAt` (a sealed Loot Drop shows only its dates). `curl -X POST http://localhost:8080/api/v1/entries/<id>/restore` puts one back in its week with its media, tags and seal (`200`, the entry; its `version` goes up by one), and `curl -X POST http://localhost:8080/api/v1/entries/<id>/erase` removes it and its stored files at once (`204`, can't be undone). Either one on an entry that isn't in Recently deleted is `404`. An entry with no title, no words and no media is never listed: `DELETE` erases it at once. A daily sweep erases entries that have waited more than 30 days. It runs at 16:00 UTC, set by `memoirist.recently-deleted.sweep-cron` (`-` turns it off, which is what the `test` profile does); to try it by hand, move an entry's `deleted_at` back 31 days with `psql` and wait for the next run, or set the property to a cron a minute ahead. [API_CONTRACT.md](API_CONTRACT.md#entries-tag-entries) ("Recently deleted (task 3.11)") has the rules.
- **On this day (task 3.12):** `curl http://localhost:8080/api/v1/entries/on-this-day` lists what the dev user wrote on today's day and month in earlier years, newest year first, at most 20, as the same short rows (`[]` when there is nothing, and then the app hides the strip). "Today" is the day in the user's time zone (Melbourne for the dev user), not the server's. To try it, create entries with memory dates on today's day and month in earlier years (`curl -X POST http://localhost:8080/api/v1/entries -H 'Content-Type: application/json' -d '{"entryDate":"2025-<MM>-<DD>","title":"A year ago"}'`) and call it; an entry dated today, a sealed Loot Drop and a deleted entry are never listed. In a year that isn't a leap year, entries from 29 February are listed on 28 February. [API_CONTRACT.md](API_CONTRACT.md#entries-tag-entries) ("On this day (task 3.12)") has the rules.
- **Tags (task 3.8):** `curl -X POST http://localhost:8080/api/v1/tags -H 'Content-Type: application/json' -d '{"name":"Work"}'` creates a tag for the dev user in your local database (sending `work` again returns the same tag with `200`); `curl http://localhost:8080/api/v1/tags` lists them by name with an `entryCount` that leaves out sealed entries. Put it on an entry with `"tagIds":["<id>"]` in the body of `POST /entries`. Rename it with `curl -X PUT http://localhost:8080/api/v1/tags/<id> -H 'Content-Type: application/json' -d '{"name":"Job"}'` and delete it with `curl -X DELETE http://localhost:8080/api/v1/tags/<id>`; entries that carried it keep their content. [API_CONTRACT.md](API_CONTRACT.md#tags-tag-tags) has the rules.
- **Sample content (task 3.16):** to build screens against a journal that isn't empty, start the `local` profile once with the property on: `./gradlew bootRun --args='--spring.profiles.active=local --memoirist.sample-content=true'`, or set `MEMOIRIST_SAMPLE_CONTENT=true` in `.env` (the name is in `.env.example`). On the first start it gives the dev user three overlapping Eras (Uni Days; Tasmania, inside it, with a cover; New job, which overlaps Uni Days only partly), four tags, a *Trip day* template and 11 entries across six weeks: one started from the template, a diary-page photo dated months back, a photo-only entry with two photos, a sealed Loot Drop, an opened Loot Drop with a reply (it is in the Opened strip), an entry with a soundtrack, a few plain ones, and one in Recently deleted. The six pictures are generated and stored through the storage service, so they come back as presigned URLs. Dates are counted back from today, so the feed always looks current. It does nothing when the dev user already has any entry (Recently deleted ones included), Era, tag or template, so a second start changes nothing, and it never adds to a journal you have been using. To start over, delete the dev user's rows (`eras`, `entries`, `weekly_logs`, `tags`, `templates`; media goes with its entries) and start again; the old pictures stay in storage under `users/00000000-0000-0000-0000-000000000001/` until you remove them (for example `curl -X DELETE 'http://localhost:8888/buckets/memoirist-media/users/00000000-0000-0000-0000-000000000001/?recursive=true'` against the SeaweedFS filer). The seeder is not a bean in the `test` profile or any profile but `local`. It also stops the app if the sample can't be written; start without the property to get past that.
- The app and the tests run in UTC. Log lines end in `Z` whatever your machine's zone is; add 10 hours (11 in daylight saving time) for Melbourne time.
- `./gradlew build` fails when a Java file isn't formatted (`spotlessCheck`); `./gradlew spotlessApply` fixes it. The formatter is palantir-java-format: 4-space indents, 120 columns.
- Tests print each result as `PASSED` or `FAILED`; the full report is `build/reports/tests/test/index.html`. Each test run starts its own Postgres container (`pgvector/pgvector:pg17`) and leaves the Compose database alone. Integration tests use the `@IntegrationTest` annotation, which gives them the `test` profile and one shared app and container per run, so each extra test class costs milliseconds, not another 30-second start. `MigrationsTest` is the exception: it runs Flyway by hand and starts a second container of its own, and so does `DevProviderAbsentInProdTest` (it starts the app under the `prod` profile). Tests that store files add `@Import(SeaweedFsTestConfiguration.class)`: a SeaweedFS container on the image Compose pins (`chrislusf/seaweedfs:4.48`, pulled on the first run), shared by every such class, which costs one more app start (task 3.1). Tests that need to say what time it is add `@Import(MutableClockConfiguration.class)`: it swaps the app's clock for a `MutableClock` that a test moves with `clockAt("2026-11-01T12:30:00Z")` (the entry tests start every test at Saturday 2026-10-31 12:00 in Melbourne). That is one more app start and one more Postgres container, shared by every entry test class through `EntryApiTest` (task 3.5). The `test` profile also switches on Hibernate's statistics (`hibernate.generate_statistics` in `src/test/resources/application-test.yml`, and nowhere else), so a test can count the SQL statements a request ran: `FeedQueryCountTest` clears `Statistics`, makes one request and reads `getPrepareStatementCount()`, which is how "a page of the feed costs the same however many entries it holds" is checked (task 3.7); `EntryListQueryCountTest` does the same for the entry list (task 3.9) and `EntryOpenedQueryCountTest` for the Opened strip (task 3.10). `EntryOpenedIndexTest` goes one step further: it runs `EXPLAIN` on the SQL Hibernate really sent for the strip, over 50,000 generated rows, and checks that Postgres reads the partial index. Plain unit tests and `@WebMvcTest` slices such as `CurrentUserHttpTest` need no Docker.

### Continuous integration (tasks 2.7 and 4.17)
GitHub Actions runs `.github/workflows/ci.yml`. Its two jobs do what you do before a commit, on a clean Linux machine, side by side:

| When | What runs |
|---|---|
| A push to `main` or to any `phase-*` branch, and every pull request (whatever branch it targets) | `backend`: `cd backend && ./gradlew build --no-daemon` on `ubuntu-latest` with Eclipse Temurin 25: compile, `spotlessCheck`, every test, the jar. `frontend` (task 4.17): `npm ci`, `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` and `npm run budget` (task 4.19) in `frontend/` with Node 24 |
| By hand: **Actions** tab, **CI**, **Run workflow** (or `gh workflow run ci.yml --ref <branch>`) | The same jobs. This works once the file is on `main` |

- The frontend job needs no backend: Vitest runs against MSW and the API types are the committed `src/api/schema.d.ts`. npm's download cache is kept between runs, keyed on `frontend/package-lock.json`. It does not run the Playwright smoke tests, which need the whole stack (below).

- The tests start their own Postgres containers and one SeaweedFS container (pulled from Docker Hub on the first run) with Testcontainers, using the Docker that `ubuntu-latest` already has. The job needs no `.env`, no Compose services and no secrets: the `test` profile carries its own settings.
- The Gradle dependencies and the Gradle distribution are cached between runs (`actions/setup-java` with `cache: gradle`). Changing `build.gradle.kts`, `settings.gradle.kts` or `gradle-wrapper.properties` starts from an empty cache, so that run is slower.
- A push to a branch with an open pull request runs the workflow twice, once for the push and once for the pull request. A newer push cancels the older run on the same branch.
- To see a run from your machine: `gh run list --workflow ci.yml --limit 5`, then `gh run view <id> --log-failed`. When the build fails, the job keeps the HTML test report and the XML results for 7 days (the `backend-test-reports` artifact): `gh run download <id> -n backend-test-reports`.
- Every action in the file is pinned to a full commit SHA, with its version in a comment. To update one, find the SHA of the new release (`gh api repos/actions/checkout/commits/<tag> --jq .sha`) and change the SHA and the comment together.
- [TECH_STACK §2](TECH_STACK.md#ci-task-27) says why it is built this way.

### Frontend (task 4.1)
```bash
cd frontend
npm ci                  # install exactly what package-lock.json says
npm run dev             # dev server on :5173; /api goes to the backend on :8080
npm test                # Vitest, once (npm run test:watch keeps it running)
npm run lint            # ESLint, then Prettier's check
npm run format          # fix formatting with Prettier
npm run typecheck       # TypeScript
npm run build           # type-check, then the production build in dist/
npm run budget          # after a build: the feed's first JavaScript, gzipped; fails over 200 kB (task 4.19, D-44)
npm run gen:api         # regenerate src/api/schema.d.ts from /v3/api-docs (backend must be running; task 4.2)
npx playwright test     # end-to-end smoke tests (task 4.17): needs Compose and the backend running, see below
```
Before saying frontend work is done: `npm test && npm run lint && npm run typecheck && npm run build && npm run budget`. The budget counts the entry chunk and every chunk `dist/index.html` preloads (design.md §6): Vite's own report lists the entry chunk alone, which is about 27 kB short. For a screen, also run the design check with the dev server up: `node docs/design/explorations/tools/audit.mjs http://localhost:5173/<path>` from the repo root, and again with `--dark` (`.claude/rules/design.md`). Capture opens from a link, so it can be checked the same way: `http://localhost:5173/?write=entry` (or `?write=page` for Diary page, task 4.6). [TECH_STACK §3](TECH_STACK.md#build-task-41) says how the project is set up and why.

### End-to-end tests (task 4.17)
The Playwright smoke tests in `frontend/e2e/` drive the real app in Chromium against the real stack. Nothing is mocked, except a Loot Drop's opening in `moments.spec.ts` (the server opens nothing before the next morning, D-10). Each test is named after its flow in [USER_FLOWS.md](USER_FLOWS.md): `f02-quick-line.spec.ts` (F-02, task 4.20: a quick line in three presses, brought into view with focus on a ten-entry week; phone presses are taps), `f03-entry-with-photo.spec.ts` (F-03), `f06-seal-entry.spec.ts` (F-06), `f08-browse-feed.spec.ts` (F-08, task 4.22: the keyboard reaches every entry's link, a tap on a photo opens the entry at that photo and a drag doesn't, and *On this day* stays open after Back while a memory says how long ago and leads to the next; it makes its two memories through the API) and `f09-edit-entry.spec.ts` (F-09, task 4.21: edit a caption and add a photo from the entry's page, then edit by keyboard from the feed's ⋯ menu; since task 4.23, delete an entry by keyboard from the ⋯ menu, whose Delete is red and whose question's Delete is filled red, with `#main` taking focus, then Undo from the toast brings the entry back), `f10-eras.spec.ts` (F-10, task 4.23: delete an Era made through the API, and the Eras list's status line says so and takes focus), `f11-template.spec.ts` (F-11, task 4.29: write a rich template by keyboard alone, a prompt, a list and bold words, check the server stored them, then choose it in Write after some text and see it go in above that text, as written; axe on `/templates` and the open form) and `f19-photo-dump.spec.ts` (F-19, task 4.24: one tap on *Photo dump* opens the sheet and the picker, the photos are prepared in the app's own worker while the plan shows, one is left out, and two entries are filed, each photo with its copies and nothing loaded from another host). F-02 and F-03 also run `e2e/axe.ts` on the feed and in open capture, F-09 on the entry view, in capture in edit mode, and (task 4.23) on the feed, the delete question, the feed with its toast and `/recently-deleted`, F-10 on `/eras`, the Delete Era question and the list after the delete, and (task 4.24) F-03 on capture with a photo and F-19 on the photo dump sheet: axe-core's WCAG 2.1 A and AA rules, failing on a serious or critical finding (task 4.20, D-13). `motion.spec.ts` (task 4.19, D-44) checks the motion budget instead of a flow: with reduced motion nothing moves, and without it every menu, dialog, panel and toast is done within 300 ms, a dialog fades out as it closes, the swipe glides, and a photo dragged in capture slides on the tokens; since task 4.22 *On this day* grows on grid rows and fades, and opens at once with reduced motion; since task 4.23 a deleted entry fades, its gap closes and Undo brings it back rising in, each within 300 ms, and with reduced motion it goes and comes back without moving; since task 4.24 a photo dump's filed entry rises in once, and with reduced motion nothing in the dump moves. `moments.spec.ts` (task 4.28) times the two signature moments frame by frame: a Loot Drop opening on its page (700 ms) and in the feed (with a tall photo too, and with the reader further down, where nothing on screen may move), and real seals from capture and the ⋯ menu (600 ms); a tap during each acts at once, reduced motion moves nothing, and layout shift stays at 0.1 or less. `hover.spec.ts` (task 4.22) checks the hand pointer on everything tappable and the hover fills on a laptop, and that a tap leaves no fill on a touch phone. Each runs twice, at phone size (375×812, capture is a sheet) and laptop size (1440×900, capture is a dialog).

```bash
docker compose up -d                                                      # Postgres and SeaweedFS
cd backend && ./gradlew bootRun --args='--spring.profiles.active=local'   # leave it running
cd frontend && npx playwright test                                        # starts Vite on :5173 itself, or reuses one already up
cd frontend && npx playwright test f06 --project=phone                    # one file, one size
cd frontend && npx playwright show-report                                 # the HTML report of the last run
```
- `e2e/global-setup.ts` asks the backend for the dev user before any test runs, and stops the run with the commands above if it doesn't answer.
- The tests write to the seeded dev journal (D-11), one at a time. The `journal` fixture in `e2e/fixtures.ts` records every entry a test creates and erases it afterwards (DELETE, then `POST …/erase`), so the journal is left as it was, even after a failed test. The sample content (`--memoirist.sample-content=true`) can be there or not, except for the inner-screens test in `f08-browse-feed.spec.ts`, which says so when it is missing.
- A failed test keeps a screenshot and a trace in `frontend/test-results/`: `npx playwright show-trace <folder>/trace.zip`. Both folders are git-ignored.
- They run on your machine, not in CI, because they need the backend and the Compose services.

## 5. Working on the code

The full plan-to-code workflow, and how the docs stay in sync, is in [WORKFLOW.md](WORKFLOW.md). In short:

- **Pick up the next task** from [SPRINT_PLAN.md](SPRINT_PLAN.md). Each one lists what to read and how to know it's done.
- **Database changes** are always a new Flyway migration in `backend/src/main/resources/db/migration/`. Never edit one that's committed (a hook blocks it). Update [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) in the same change.
- **API changes** start in [API_CONTRACT.md](API_CONTRACT.md); then run `npm run gen:api` so the frontend types follow.
- **Which doc wins:** the [README](../README.md) on what users get and in which phase; [DECISIONS.md](DECISIONS.md) on how it works (D-27). Record decisions with `/record-decision`.
- **Screens and end-to-end tests** follow [USER_FLOWS.md](USER_FLOWS.md); design work lives in [design/](design/).
- **Secrets** stay in `.env`. New variables go in `.env.example` with a placeholder.
- **Commits:** one per task, message `Sprint <id>: <summary>`.

## 6. Working with Claude Code

The repo is set up so Claude follows the project's rules automatically.
- [CURRENT_SKILLS.md](CURRENT_SKILLS.md) lists every skill, subagent, hook, rule and prompt, and what Claude reads at the start of every session.
- [WORKFLOW.md](WORKFLOW.md) says which tool to use when, with text to copy.

A typical task: start a fresh session, run `/implement-task`, approve the plan, let it build and test, ask spec-reviewer to check, then commit.

Personal, uncommitted settings go in `.claude/settings.local.json` or `CLAUDE.local.md` (both gitignored).

In the Claude desktop app, `.claude/launch.json` lets Claude start the frontend and open it in the app's browser pane. `frontend` is the dev server (port 5173). `frontend-build` serves the last `npm run build` with `vite preview` (port 4173), which is what `audit.mjs --slow` should measure: the dev server's unbundled scripts are megabytes no phone downloads. It runs nothing on its own.

## 7. Troubleshooting

| Problem | Likely cause and fix |
|---|---|
| `failed to connect to the docker API` | Docker Desktop isn't running. Start it and wait until it says it's running |
| The starter page says "Something went wrong. Try again." in development | The Vite proxy found no backend on :8080 and answered `502` with an empty body itself. That isn't one of our problems, so the client retries twice, then shows the general message. Start the backend from `backend/` |
| Port 5432, 8333, 8888, 8080 or 5173 already in use | Another Postgres, app or Compose project (check `docker ps`) is using it. Stop it, or find it with `netstat -ano \| findstr :5432` |
| Port 8080 still answers after you closed the terminal that ran `./gradlew bootRun` | The app runs in its own Java process, started by the Gradle daemon, so closing or killing the terminal can leave it running. Find its PID with `netstat -ano \| findstr :8080`, then `taskkill //PID <pid> //F` in Git Bash (`taskkill /PID <pid> /F` in cmd). Next time, stop it with Ctrl+C in that terminal |
| The backend fails to start with `Failed to configure a DataSource: 'url' attribute is not specified` (`local` profile) | `.env` wasn't loaded. The `local` profile reads `../.env` relative to the working directory, so start it from `backend/` (an IDE run configuration needs `backend/` as its working directory), and check that `.env` has `DB_URL`. A missing `.env` is skipped without a warning (`optional:`, TECH_STACK §1), so the first sign is the first missing setting. `application.yml` gives an unset variable an empty value (`${DB_URL:}`), which is why the message names the datasource rather than showing a literal `${DB_URL}` |
| The backend stops with `Binding to target com.memoirist.storage.StorageProperties failed` | One of the `STORAGE_*` values in `.env` is missing, empty or invalid. The message lists each bad property with its value and where it came from (for example `System Environment Property "STORAGE_PRESIGN_TTL"`) and the reason. Fix that line, or unset the OS environment variable that overrides it. The presign TTL must be 1 to 60 minutes (`PT60M`), and the bucket name must follow S3's rules |
| `docker compose` says `required variable POSTGRES_PASSWORD is missing a value` (or another variable) | `.env` is missing, or it lacks that variable or leaves it empty. Copy `.env.example` to `.env`, or add the line. Compose requires all five variables it uses, so that SeaweedFS never starts without its keys (D-03) |
| `password authentication failed`, or a role or database that `does not exist`, after you changed `POSTGRES_USER`, `POSTGRES_PASSWORD` or `POSTGRES_DB` in `.env` | Postgres applies them only when its volume is first created. Put the old values back, or change the database to match (for a new password: `docker compose exec postgres psql`, then `\password <user>`), or start again with `docker compose down -v`, which deletes all local data |
| `docker compose exec postgres psql` says `the input device is not a TTY` | Git Bash's own window (mintty) isn't a Windows console. Prefix the command with `winpty`, or use Windows Terminal. For a one-off query, `docker compose exec -T postgres psql -c 'select 1'` needs no terminal |
| The backend stops at startup with `Cannot reach object storage at http://localhost:8333 to check the bucket 'memoirist-media'` (task 3.1) | The `local` profile checks for the bucket when it starts, and creates it if it is missing. Either SeaweedFS isn't running (`docker compose up -d`, then `docker compose ps` should show `healthy`), or it refuses the keys: the cause line below the message says `Connection refused` for the first, and an `S3Exception` with a `403` status for the second (see the next row) |
| S3 calls fail with `InvalidAccessKeyId` or `SignatureDoesNotMatch` | The client's keys differ from SeaweedFS's. SeaweedFS reads them from `.env` when its container is created: after editing `.env`, run `docker compose up -d`, which recreates it with the new keys (the old ones stop working), and restart the backend if it's running, so both sides use the new keys |
| Backend fails with a Flyway checksum error | A migration was changed after your local database applied it. If it's committed, revert it and add a new migration instead. If it was never committed, you can keep editing it, but your local database no longer matches: reset it with `docker compose down -v`, which deletes all local data. (Line endings don't matter: Flyway's checksum ignores LF versus CRLF.) |
| Backend fails "schema-validation: missing column" | Entity and migrations disagree. Add a migration; don't change `ddl-auto` |
| `POST /api/v1/music/search` answers `503 music-search-unavailable` (task 3.14) | `detail` tells which cause. *Music search isn't set up on this server*: `SPOTIFY_CLIENT_ID` or `SPOTIFY_CLIENT_SECRET` in `.env` is empty (restart after editing). *Spotify isn't answering searches right now*: Spotify refused the login (wrong id or secret, or the developer account lost Premium), is rate-limiting a new app (`429`), or couldn't be reached. The log line has the exception classes (for example `HttpClientErrorException$TooManyRequests`) and no message: search words are never logged, so there is no URL to look at |
| Photos don't load after the tab sat open a while | Presigned links expire after 60 minutes; refocusing the tab refetches them. If they still fail, check SeaweedFS is running |
| `./gradlew: Permission denied` | `gradlew` lost its executable bit (Git on Windows doesn't track it unless told to). Run `chmod +x gradlew` locally; to fix it for everyone, `git update-index --chmod=+x backend/gradlew` and commit |
| `./gradlew: /bin/sh^M: bad interpreter` | Line endings: run `git add --renormalize .` (`.gitattributes` keeps `gradlew` as LF) |
| `spotlessCheck` fails, and its diff shows every line changing from `\n` to `\r\n` | Spotless follows git's line-ending rules. With `core.autocrlf=true` (Git for Windows' default) git checks text files out with CRLF, so Spotless expects CRLF too, and a file saved with LF fails. Run `./gradlew spotlessApply`; git still stores the file with LF |
| `./gradlew` says `JAVA_HOME is set to an invalid directory`, or `./gradlew --version` shows a JVM other than 25 | The wrapper starts Gradle with `$JAVA_HOME/bin/java`; it uses `java` on `PATH` only when `JAVA_HOME` is unset. Point `JAVA_HOME` at the JDK 25 folder, then restart the terminal, your IDE and Claude Code, because a running program keeps the environment it started with. `echo $JAVA_HOME` should show the JDK 25 folder |
| Tests hang or fail to start containers | Docker isn't running, or it's low on memory. Give Docker Desktop at least 4 GB |
| CI fails but `./gradlew build` passes on your machine | Four usual causes. (1) Line endings: CI checks out LF files, so `spotlessCheck` fails if the committed text has CRLF; check with `git ls-files --eol backend` (every text file should say `i/lf`). (2) Case: Linux tells `Entry.java` from `entry.java`, Windows doesn't. (3) A test reads `.env` or a Compose service, which CI doesn't have. (4) `gradlew` lost its executable bit (`git ls-files -s backend/gradlew` should start with `100755`). To reproduce on Linux, build a clean copy in a container; the journal entry for task 2.7 shows how |
| Frontend types out of date | Start the backend, then `npm run gen:api` |
| `npm run lint` fails only at `prettier --check` | The formatting differs from Prettier's. Run `npm run format`. Line endings don't count: `.prettierrc.json` sets `endOfLine: auto`, so CRLF checkouts pass |
| `/api` calls from the dev server answer `500` or `ECONNREFUSED` in the Vite log | The backend isn't running on :8080. Start it (and `docker compose up -d` first) |

## 8. Your real journal (`scripts/journal.sh`)

You can use memoirist for real before Phase 2, on this machine, without risking your entries while you build. The journal is a second copy of the app with its own data. Your dev database stays free to break.

| | Dev (what you build against) | Journal (what you write in) |
|---|---|---|
| Runs | your working tree, uncommitted changes included | one **commit** (HEAD by default), checked out and built in `.journal/src` (a git worktree, gitignored) |
| App | http://localhost:5173, backend :8080 | http://localhost:5174, backend :8081 |
| Docker project | `memoirist` (volumes `memoirist_*`) | `memoirist-journal` (volumes `memoirist-journal_*`), Postgres :5433, S3 :8334, filer :8889 |
| `docker compose down -v` | deletes it | can't reach it (it is another project) |
| Backups | none | `~/memoirist-backups` (`C:\Users\<you>\memoirist-backups`), one before every start, the last 30 kept |

**Running it:** `npm start` and the `journal:*` scripts (Quick start) call `Journal.cmd`, which you can also double-click. It runs `scripts/journal.sh` in Git Bash by its full path, because plain `bash` can be WSL's. In Git Bash you can run the script directly:

Both use the same `docker-compose.yml` and `.env`; the script only moves the host ports (`POSTGRES_HOST_PORT`, `S3_HOST_PORT`, `FILER_HOST_PORT`). They can run at the same time.

```bash
scripts/journal.sh start            # back up, build HEAD (a few minutes the first time), open :5174; Ctrl+C stops it
scripts/journal.sh start <commit>   # run an earlier commit or another branch's tip instead
scripts/journal.sh stop             # stop the journal's app and containers; data stays
scripts/journal.sh backup [label]   # back up now, e.g. before you try something
scripts/journal.sh list             # backups, newest first, with their entry counts
scripts/journal.sh restore <name>   # replace the journal with a backup (it backs up the current state first)
scripts/journal.sh status           # the migrations this journal has run (flyway_schema_history), and its counts
```

**How your data survives new code.** Committing a task is releasing it to your journal. On the next `start`:
1. The script backs up the journal: the database with `pg_dump`, then SeaweedFS's data folder. The dump comes first, so every photo it refers to is already stored.
2. It builds the commit. A commit it has already built is reused.
3. The backend starts, and Flyway compares `db/migration` with `flyway_schema_history`. It runs each new `V<n>__*.sql` once and skips the ones already run. This is the only moment the schema changes, so the backup from step 1 always comes from just before it.

A backup is a folder `<date>_<time>_<label>` holding `journal.dump`, `media.tar.gz` and `manifest.txt` (the commit, counts and migrations). Both archives are read back after they are written. A failed backup leaves nothing behind.

**When Flyway refuses to start the journal.** The backend stops, and `start` prints the end of `.journal/backend.log`. Your data is unchanged.
- `Validate failed: Migration checksum mismatch`: a migration the journal already ran was edited after it was committed (for example, amended or rebased on a branch). Put the file back as it was. If the edited version must stay, `scripts/journal.sh restore` the backup from before that migration first ran, then start again.
- A migration that fails part way: in Postgres, Flyway runs each migration in a transaction, so a failure is rolled back. Fix it in a **new** commit and start again.
- A migration that ran but did the wrong thing (dropped a column, say): `restore` the `before-<commit>` backup from before it, fix the migration, and start again.

**What backups don't cover.** They stay on this disk, so a failed disk or a lost laptop takes them too. Copy the folder somewhere else now and then (`MEMOIRIST_BACKUP_DIR` moves it). Never point the dev commands at the journal's ports, and never run `docker compose -p memoirist-journal down -v`.

The script's settings come from `JOURNAL_PROJECT`, `JOURNAL_*_PORT`, `MEMOIRIST_BACKUP_DIR` and `JOURNAL_KEEP_BACKUPS`. Set them all to rehearse a restore in a throwaway project, then delete it with `docker compose -p <name> down -v`.
