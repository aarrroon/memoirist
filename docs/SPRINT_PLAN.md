# Sprint Plan: memoirist

> The build order. Each task is sized for one Claude Code session: start it with `/implement-task <id>`. A task is done only when every **Done when** item has been checked by running something. Tick the box (`- [x]`) when it is.

**Rules for every task**
- Build only what the current phase needs: no tables, endpoints or libraries from later phases.
- Write tests with the task, not later.
- Update API_CONTRACT.md, DATABASE_SCHEMA.md and DECISIONS.md in the same change when the task changes them.
- If the docs are unclear or disagree with each other, ask before guessing.
- If a task would change what the README promises, or in which phase, ask first (D-27).

| Phase | Sprints | Theme (README name first) |
|---|---|---|
| 1 | 1–4 | The core journal: infrastructure, backend API, React UI (local MVP) |
| 2 | 5 | Online, with accounts: cloud deployment, auth, sharing, installing the app |
| 3 | 6 | Memories with friends: groups, sealed trips and trip Eras |
| 4 | 7 (expect to split into 7a, 7b and 7c) | The AI biographer, reading paper diaries, and the shared trip story |
| 5 | 8 | On your phone: offline, scan mode, polish |
| 6 | 9 | Looking back with you: insights and coaching |

The phases follow D-31: groups come before the AI biographer, and the phone extras come after it.

---

## Phase 1: The core journal (local MVP)

### Sprint 1: Setup and local infrastructure

- [x] **1.1 Claude Code setup and specs in Markdown**
  - CLAUDE.md, `.claude/` (settings, rules, skills, migration-guard hook), `docs/*.md` converted from the Gemini drafts with D-01…D-18 applied, `.gitignore`, `.env.example`.

- [x] **1.2 Machine prerequisites**
  - **Do:**
    - Install JDK 25 (for example, Eclipse Temurin 25) and make sure `java` is on `PATH`.
    - Confirm Docker Desktop is running and Node is 22 or later.
    - Copy `.env.example` to `.env`.
    - context7 (up-to-date library docs) is already set up in `.mcp.json`; nothing to install.
  - **Done when:** `java -version` reports 25, `docker info` succeeds, `node -v` is 22 or later, and `.env` exists (and is gitignored).

- [x] **1.3 Docker Compose: Postgres and SeaweedFS**
  - **Read:** TECH_STACK §1, D-03, D-04.
  - **Do:**
    - Root `docker-compose.yml` with two services:
      - `pgvector/pgvector:pg17` on 5432.
      - SeaweedFS on S3 port 8333 and filer UI port 8888, with a pinned image tag. Don't publish its internal 8080.
    - Named volumes, health checks, and credentials from `.env`.
    - SeaweedFS's S3 credentials come from environment variables mapped from `.env` (D-03). Commit no identity file.
  - **Done when:**
    - `docker compose up -d` shows both services healthy.
    - `psql` (or `docker compose exec postgres psql`) connects to database `memoirist`.
    - An S3 call with the `.env` credentials (for example, the `amazon/aws-cli` container with `--endpoint-url`) can create and list a bucket.
    - The same call without signing (`--no-sign-request`) is rejected with `403`.

### Sprint 2: Backend foundation

- [x] **2.1 Spring Boot 4 project**
  - **Read:** TECH_STACK §2 (Layout), D-02, D-15.
  - **Do:**
    - `/backend` with the Gradle wrapper and Kotlin DSL, a Java 25 toolchain (and a Gradle version that supports Java 25), and Spring Boot 4.x (latest patch).
    - Starters: web, data-jpa, validation, actuator.
    - Libraries: Flyway (+ `flyway-database-postgresql`), PostgreSQL driver, springdoc-openapi (the Boot-4-compatible line), AWS SDK v2 `s3`.
    - Test dependencies: spring-boot-starter-test and Testcontainers (postgresql, junit-jupiter).
    - Spotless.
  - **Done when:** `./gradlew build` passes; the app starts with `--spring.profiles.active=local`; `/actuator/health` is `UP`; `/swagger-ui.html` loads.

- [x] **2.2 Configuration and profiles**
  - **Read:** TECH_STACK §2 (Profiles, Cross-cutting rules), D-07.
  - **Do:**
    - `application.yml`, `application-local.yml` and `application-test.yml`.
    - `ddl-auto=validate`, `hibernate.jdbc.time_zone=UTC`, UTC default in `main`, and a `Clock` bean.
    - Multipart limits of 25 MB per file and 30 MB per request.
    - A `StorageProperties` `@ConfigurationProperties` record with `endpoint`, `public-endpoint`, `region`, `bucket`, `access-key`, `secret-key`, `path-style` and `presign-ttl`.
    - Flyway locations per profile.
    - The `local` profile imports `../.env`.
  - **Done when:** a test asserts the JVM default zone is UTC and the `Clock` bean exists; the app boots locally against Compose.

- [x] **2.3 V1 migration and local seed**
  - **Read:** DATABASE_SCHEMA (Phase 1 tables, V1 SQL, seed).
  - **Do:** `db/migration/V1__core_schema.sql` and `db/seed-local/R__seed_dev_user.sql`, exactly as specified, including `users.birthday` and `entries.reply_to_entry_id` (D-33), `soundtrack` on `entries`, `weekly_logs` and `eras` (D-35), `eras.cover_media_id` (D-36), `media.purpose` (D-20), `entries.unlock_seen_at` (D-10), `entries.deleted_at` (D-30), `entries.version` (D-23), `entries.date_unknown` (D-34) and the 1900 date check (D-09). There's no week–Era table: Eras are worked out from their dates (D-22).
  - **Done when:** a Testcontainers test applies the migrations to an empty database and finds the dev user; local boot shows V1 in `flyway_schema_history`.

- [x] **2.4 Entities and repositories**
  - **Read:** `.claude/rules/backend.md`, DATABASE_SCHEMA, D-12.
  - **Do:**
    - Entities: `User`, `Era`, `Template`, `WeeklyLog`, `Entry`, `Media`, `Tag` (with `entry_tags` as the link). There's no week–Era entity (D-22).
    - Two base classes (D-12): `BaseEntity` (UUID `id`, `Persistable<UUID>`) and `TimestampedEntity` (adds `@CreationTimestamp` and `@UpdateTimestamp` `Instant`s). `Media` extends `BaseEntity` and keeps `uploadedAt`; the rest extend `TimestampedEntity`.
    - `Entry.version` is a `@Version` field (D-23).
    - JSONB fields use `@JdbcTypeCode(SqlTypes.JSON)`.
    - `Entry.media` uses `@OrderBy("displayOrder ASC")` and `@BatchSize(size = 50)`.
    - Repositories with user-scoped finders (`findByIdAndUserId`, …). Entry finders leave out entries in Recently deleted (D-30).
  - **Done when:** the context loads with `validate`; a repository test proves a user-scoped finder doesn't return another user's row; saving an entity with a preset ID issues an INSERT with no SELECT first; and the entry finders skip entries in Recently deleted.

- [x] **2.5 Current user resolution**
  - **Read:** D-11, `.claude/rules/security.md`.
  - **Do:** a `CurrentUserProvider` interface and `DevHeaderCurrentUserProvider` (`@Profile({"local","test"})`).
  - **Done when:** tests prove that:
    - the header is honoured
    - a missing header falls back to the dev user
    - a malformed header returns `400 malformed-request`
    - in a non-local profile, the dev provider bean doesn't exist

- [x] **2.6 Global error handling**
  - **Read:** API_CONTRACT (Errors).
  - **Do:** extend the existing `common/GlobalExceptionHandler` (task 2.5 created it and it already maps `malformed-request`; do not add a second advice) so it maps the remaining exceptions to the `ProblemDetail` types listed in API_CONTRACT (`timestamp`, `fieldErrors`), with no stack traces in responses.
  - **Done when:** tests cover `400` with `fieldErrors`, `404`, `409`, `409 entry-stale` (from an optimistic-locking failure), `413` and `500`.

- [x] **2.7 CI: backend**
  - **Do:** `.github/workflows/ci.yml` with a backend job that runs `./gradlew build` on JDK 25 with Testcontainers.
  - **Done when:** the workflow passes on GitHub. If no remote exists yet, the YAML validates and the job's commands pass locally.

### Sprint 3: Phase 1 API

- [x] **3.1 Storage service**
  - **Read:** TECH_STACK §2 (Storage), D-03, D-17.
  - **Do:**
    - `StorageService`: put, delete and presign, with `S3Client` using `endpoint` and `S3Presigner` using `public-endpoint`.
    - Path-style access.
    - A local-profile bucket bootstrap.
    - After-commit object deletion.
  - **Done when:** a Testcontainers test (SeaweedFS) uploads, presigns (URL host = public endpoint; GET returns the bytes) and deletes.

- [x] **3.2 `/users/me`**
  - **Read:** D-07, API_CONTRACT §Users.
  - **Also decide:** what a well-formed `X-Dev-User-Id` naming a user who isn't there does when a create inserts a row (foreign key error or `404`); see API_CONTRACT (Who is the current user?).
  - **Done when:** tests prove GET and PATCH work; an unknown timezone returns `400`; a `displayName` that is blank or over 100 characters returns `400`. (`birthday` is task 3.13.)

- [x] **3.3 Eras CRUD** (`/new-endpoint`)
  - **Read:** D-22, API_CONTRACT §Eras.
  - **Done when:** every row of API_CONTRACT §Eras works and is tested (soundtracks are tested in 3.14 and covers in 3.15), including:
    - another user's era returns `404`
    - deleting an Era leaves its weeks, their entries and their other Eras untouched
    - a new Era holds the existing weeks its dates overlap
    - changing its dates changes which weeks it holds
    - `GET /eras/{id}` counts only the entries inside its dates, so an Era from Saturday to Sunday doesn't count the rest of the week; sealed entries and entries in Recently deleted aren't counted (D-10, D-30)
    - a week's `eras` list puts pinned Eras first, then the latest start (D-22)

- [x] **3.4 Templates CRUD** (`/new-endpoint`)
  - **Done when:** every row of §Templates works and is tested; subheading limits are enforced.

- [x] **3.5 Entries: create, read, update, delete, seal, redaction**
  - **Read:** D-05, D-08, D-09, D-10, D-12, D-30, API_CONTRACT §Entries.
  - **Do:** `WeekCalendar` (weeks always start on Monday, D-08), `EntryContentValidator`, `ContentTextExtractor`, `EntryMapper` (the only Entry→DTO path), and `EntryService` seal rules.
  - **Done when:** tests prove:
    - an optional title is saved, and a blank title is `400`
    - the first entry of a week creates the week, and the second reuses it
    - an entry written at 23:30 on Sunday Melbourne time lands in that Melbourne week, even though it's Sunday morning in UTC
    - a daylight-saving week boundary works
    - backdating works; a future date, or one before 1900-01-01, returns `400`
    - changing the date moves the entry to the matching week and clears `dateUnknown`; `dateUnknown: true` on create is saved and shown, sealed or not (D-34)
    - disallowed nodes and `javascript:` links return `400`
    - a sealed entry is redacted on GET, PUT and seal responses (the feed and week detail are tested in 3.7)
    - editing a sealed entry returns `409`, as does moving its seal earlier
    - a `PUT` with an older `version` returns `409 entry-stale` and changes nothing; a current one saves and returns the next `version` (D-23)
    - deleting an entry, sealed or not, moves it to Recently deleted, after which `GET`, `PUT` and `seal` return `404` (restore, erase and the sweep are task 3.11)
    - another user's entry returns `404`
    - replaying an existing ID returns `200`; another user's ID, or one in Recently deleted, returns `409`

- [x] **3.6 Media**
  - **Read:** API_CONTRACT §Media, D-17, D-20.
  - **Do:** upload (type, size, count and `purpose` checks), reorder (deferrable unique), delete with gap closing, and stored-file cleanup when an entry is erased (D-30).
  - **Done when:** tests cover the `415`, `413`, item-limit and sealed (`409`) cases; a `PAGE_SCAN` that isn't an image (`415`) and an unknown purpose (`400`); a reorder swap; and stored objects disappearing after deleting a media item and after erasing an entry, while deleting an entry keeps them (D-30).

- [x] **3.7 Weekly logs and feed**
  - **Read:** API_CONTRACT §Feed and §Weekly logs, TECH_STACK §2 (Weeks and the feed), D-22.
  - **Done when:**
    - the feed and week detail (`GET /weekly-logs/{id}`) show sealed entries redacted (D-10)
    - the feed returns only non-empty weeks, newest first, with their Eras and redacted entries; entries in Recently deleted don't count, so a week whose entries are all deleted is left out (D-30)
    - the query count for a page doesn't grow with the number of entries or media (assert with Hibernate statistics)
    - PUT (the title), close and reopen work
    - a week's `eras` are every Era whose dates overlap it, pinned first and then latest start, via `WeekEras.of` (built in 3.3), and change as soon as an Era's dates change (D-22)

- [x] **3.8 Tags** (`/new-endpoint`)
  - **Read:** D-10, D-26, API_CONTRACT §Tags and §Entries.
  - **Do:** tag CRUD; `tagIds` on `POST` and `PUT /entries`; `tags` on `Entry` through `EntryMapper`.
  - **Done when:** tests prove tags are scoped to the user; names are unique ignoring case (creating a duplicate returns the existing tag); renaming to an existing name is `409`; deleting a tag untags its entries; more than 20 tags is `400`; another user's tag ID is `404`; a sealed entry's tags are hidden and can't be changed (`409`); and `entryCount` doesn't count sealed entries.

- [x] **3.9 Entry list for the timeline**
  - **Read:** D-10, D-24, D-25, API_CONTRACT §EntrySummary and `GET /entries`.
  - **Do:** `GET /entries` with paging and an optional `tagId`, returning `EntrySummary` rows with `title`, `previewLine`, media counts, `firstMediaKind` and tags.
  - **Done when:** tests prove:
    - ordering (newest memory date first, then newest created)
    - the tag filter, which never returns sealed entries
    - `previewLine` is the caption's first non-heading line, capped at 120 characters, falling back to the first heading
    - `firstMediaKind` names the first media item
    - a sealed entry's title, preview, counts, media kind and tags are hidden
    - the query count per page doesn't grow with the number of entries

- [x] **3.10 Opened Loot Drops**
  - **Read:** D-10, API_CONTRACT §Entries.
  - **Do:** `GET /entries/opened` and `POST /entries/{entryId}/mark-seen`; sealing an entry clears `unlock_seen_at`.
  - **Done when:** tests with a fixed `Clock` prove an entry appears once its unlock time passes, disappears after mark-seen, appears again after being sealed and unlocking again, and never appears while sealed (mark-seen returns `409`); another user's entry returns `404`.

- [x] **3.11 Recently deleted** (D-30, `/new-endpoint`)
  - **Read:** D-30, API_CONTRACT §Entries.
  - **Do:** (erase and the sweep must call `EntryErasure.erase(entry)` inside a transaction, and read an entry's media with native queries only: TECH_STACK Storage, DATABASE_SCHEMA entity notes.) `GET /entries/deleted`, `POST /entries/{entryId}/restore` and `/erase`, and a sweep that erases entries deleted more than 30 days ago, with their stored files. The sweep is a service method that is safe to repeat; a daily `@Scheduled` job only calls it, so Sprint 5 can start it another way (Q5).
  - **Done when:** tests with a fixed `Clock` prove:
    - a deleted entry is left out of the feed, its week, the timeline, tag counts and filters, and the Opened strip, and comes back in all of them when restored
    - restoring keeps its media, tags and seal, and a sealed entry stays redacted in the list
    - erasing, and the sweep after 30 days, remove the entry and its stored files, and the sweep leaves younger ones alone
    - an empty entry is erased at once and never listed
    - restore and erase return `404` for an entry that isn't in Recently deleted, or is another user's

- [x] **3.12 On this day** (D-32, `/new-endpoint`)
  - **Read:** D-10, D-30, D-32, API_CONTRACT §Entries.
  - **Do:** `GET /entries/on-this-day`: the user's entries from the same day and month in earlier years, newest year first, as `EntrySummary` rows.
  - **Done when:** tests with a fixed `Clock` prove:
    - entries from earlier years on the same day are listed, and this year's aren't
    - sealed and deleted entries never appear
    - entries from 29 February appear on 28 February in a year that isn't a leap year
    - "the same day" follows the user's timezone
    - another user's entries never appear

- [x] **3.13 Loot Drop replies and the birthday** (D-33, `/new-endpoint`)
  - **Read:** D-10, D-33, API_CONTRACT §Users and §Entries.
  - **Do:** `birthday` on `GET` and `PATCH /users/me`; `replyToEntryId` on `POST` and `PUT /entries`; `replyToEntryId` and `replyIds` on `Entry`.
  - **Done when:** tests prove:
    - a reply can point only at the user's own Loot Drop that has opened; a sealed one or an entry that was never sealed is `400`, and another user's is `404`
    - `replyIds` lists an opened Loot Drop's replies
    - deleting either entry leaves the other
    - a birthday in the future is `400`
    - a sealed reply is redacted like any entry

- [x] **3.14 Soundtracks and Spotify search** (D-35, `/new-endpoint`)
  - **Read:** D-29, D-35, API_CONTRACT §Entries, §Weekly logs, §Eras and §Music.
  - **Do:**
    - `soundtrack` (a checked Spotify URI) on entries, weeks and Eras.
    - A `SpotifyProperties` record and a `MusicSearchService` that gets an app-only token with the client credentials flow, reuses it until it expires, and calls Spotify's search.
    - `POST /music/search`.
  - **Done when:** tests against a stubbed Spotify (never the real one) prove:
    - a malformed URI is `400`
    - a sealed entry's soundtrack is hidden
    - search returns at most 10 results
    - missing settings, or a `429` from Spotify, return `503 music-search-unavailable`
    - the token is fetched once and reused
    - search terms appear in none of our URLs and in no log line, including `RestClient` request logging (the call to Spotify itself carries them, over HTTPS)

- [x] **3.15 Era covers** (D-36)
  - **Read:** D-10, D-30, D-36, API_CONTRACT §Eras.
  - **Do:** `coverMediaId` on `POST` and `PUT /eras`, and a presigned `cover` on the Era shape.
  - **Done when:** tests prove:
    - a cover must be an image from one of the user's own entries; anything else, or a photo from a sealed entry, is `400`; another user's, or one from an entry in Recently deleted, is `404`
    - the cover is hidden while its entry is sealed or in Recently deleted
    - removing the photo clears the cover

- [x] **3.16 Local sample content**
  - **Read:** D-11, TECH_STACK §2 (Profiles).
  - **Do:** a seeder that runs only in the `local` profile, behind a property (for example `memoirist.sample-content=true`). It creates overlapping Eras, tags, a template and a few weeks of entries: one started from the template, a backdated diary page, a photo-only entry, a sealed Loot Drop, an entry with a soundtrack and an entry in Recently deleted, and one Era has a cover. A few generated placeholder images are uploaded through `StorageService`. Running it twice changes nothing.
  - **Done when:** on an empty local database with the property on, `GET /feed` returns the sample content, and a test proves the seeder bean doesn't exist in the `test` profile.

- [x] **3.17 API review**
  - **Do:** run `/sync-docs`; check that every endpoint has its tag and documented error responses in Swagger.
  - **Done when:** no drift remains between `/v3/api-docs` and API_CONTRACT.md.

### Sprint 4: React UI

**Every screen task:** build from `docs/design/DESIGN.md` (D-41) and follow `.claude/rules/design.md` (D-40); compare with the round 3 mockup, but never copy its code. Before ticking it, run `node docs/design/explorations/tools/audit.mjs <url>` on each screen the task built or changed, and quote the result at phone and laptop width.

- [x] **4.1 Scaffold the frontend**
  - **Read:** TECH_STACK §3, D-13, D-40.
  - **Do:**
    - Vite + React 19 + TypeScript in `/frontend`.
    - Tailwind v4 (CSS-first config), with the design tokens from `.claude/rules/design.md` in `src/index.css` and Tailwind's default colours, fonts, text sizes, weights, radii and shadows removed (D-40).
    - ESLint + Prettier, Vitest + React Testing Library + MSW.
    - A Vite proxy from `/api` to `:8080`.
    - Scripts: `dev`, `build`, `test`, `lint`, `typecheck`, `gen:api`.
  - **Done when:** `npm run build`, `npm test`, `npm run lint` and `npm run typecheck` all pass; the starter page uses only the tokens and passes the design check (`tools/audit.mjs`) at both widths.

- [x] **4.2 API client and data layer**
  - **Do:**
    - `gen:api` (openapi-typescript writes `src/api/schema.d.ts`).
    - An openapi-fetch client that sends `X-Dev-User-Id` only in dev.
    - A TanStack Query provider and a query-key factory, with `staleTime` below 60 minutes.
  - **Done when:** a typed `useMe()` hook renders the dev user's name against the running backend; a component test uses MSW.

- [x] **4.3 Routing, shell and time utilities**
  - **Do:**
    - React Router routes: `/` (feed), `/entries` (all-entries timeline), `/weeks/:weekId` (week summary), `/eras`, `/templates`, `/tags`, `/settings`, `/recently-deleted`.
    - The app shell.
    - A Zustand UI store.
    - `lib/time.ts` (formatting in the user's zone, "today" in the user's zone).
  - **Done when:** time utilities have unit tests covering a Melbourne daylight-saving change and a non-Melbourne zone.

- [x] **4.4 Feed**
  - **Do:** infinite scroll over `GET /feed` (`useInfiniteQuery`), sticky era headers and week sections. A week in several Eras is grouped under `eras[0]`, with the others as chips; when `eras[0]` sits wholly inside another of the week's Eras, the week shows as a section nested inside that Era, one level deep (D-22).
  - **Done when:** the feed shows the local sample content (3.16); there are empty, loading and error states; component tests pass.

- [x] **4.5 Entry card**
  - **Read:** D-17 (photos store their size), D-40, D-41, DESIGN.md §4 (Swipe).
  - **Do:**
    - Backend first (`/new-migration`, then the media endpoints): `V2__media_dimensions.sql` adds `media.width` and `media.height` (nullable, both or neither). An upload reads an image's size from its header without decoding it; voice notes and unreadable headers stay `null`. `Media` responses gain `width` and `height` (`@Schema(nullable = true)`, and `ApiDocsContractTest`), then `npm run gen:api`.
    - An Embla carousel (images and an audio player; keyboard-operable) whose height is reserved from the first photo's shape, kept between 4:5 and 1.91:1 (4:5 when it has no size), with dots below.
    - A read-only caption rendered from JSON (no `dangerouslySetInnerHTML`).
  - **Done when:** an upload test stores the size of a JPEG, a PNG and a WebP, and `null` for a voice note and an unreadable image; component tests cover image-only, caption-only and mixed entries, a tall, a wide and a size-less first photo; the feed's layout shift is 0.1 or less (`audit.mjs`).

- [x] **4.6 Capture modal**
  - **Do:**
    - An optional title field and a TipTap editor (StarterKit + Link with a protocol allow-list).
    - A template picker that inserts headings above any existing text (D-23); template headings left empty are removed on save (D-06).
    - A memory-date picker (default today, never in the future, not before 1900).
    - A tag picker that can create a new tag inline.
    - Multi-file upload with reorder; failed items stay with retry or remove (D-23). A photo can be marked as a diary page (D-20).
    - A draft kept in local storage, and a keep-or-discard prompt on close (D-23).
    - The flow: create (client UUID) → upload → reorder.
  - **Done when:** creating an entry with a title, a tag and two photos shows it in the feed in the right week; save is disabled for an empty entry; an empty template prompt isn't saved; a photo marked as a diary page is saved as a page; a backdated save shows a toast that links to its week; a reload keeps the draft; validation errors from the API are shown on the right fields; a `409 entry-stale` keeps the typed text and offers to load the latest version (D-23).

- [x] **4.7 Voice notes**
  - **Do:** a `MediaRecorder` recorder that picks `audio/webm;codecs=opus` or `audio/mp4`.
  - **Done when:** a recording uploads and plays back in Chrome. Note whether Safari or iOS could be tested.

- [x] **4.8 Loot Drops in the UI**
  - **Read:** D-10, D-41, DESIGN.md §4 (Loot Drops) and §5 (the travelling star).
  - **Do:** a seal dialog (pick a day; it opens at 09:00 in the user's timezone, D-23; then a confirmation repeating the date and time), the travelling star as one SVG in `src/assets/`, a sealed card with a live countdown, the Loot Drop page, a `409` that surfaces as a friendly message, and an *Opened* row that takes On this day's place at the top of the feed (D-10, D-41).
  - **Done when:** sealing an entry turns it into a sealed card; under a day heading the card shows only the opening date and the countdown, and elsewhere the memory date too; the countdown is correct in the user's zone; the star's lit part matches the days travelled; once the unlock time passes, the entry shows in the Opened row until it is opened or dismissed.

- [x] **4.9 Eras, templates and settings pages**
  - **Do:** CRUD for eras and templates, with an Era page that lists its weeks and counts only the entries inside its dates (D-22); backend: `GET /eras/{id}` leaves out weeks with no entry to show (D-22, with a test holding a sealed, a deleted and an out-of-range entry); a gallery of starter templates that adds an editable copy with one tap (D-06); settings for display name, timezone and birthday (D-33), and *Appearance* (match phone, light or dark, kept on the device, D-41); a *show first in the feed* pin on each Era (D-22).
  - **Done when:** changing the timezone changes the displayed times; Appearance switches the whole app at once and survives a reload, and *Match phone* follows the phone's setting; changing an Era's dates regroups the feed; pinning an Era moves its shared weeks under it; adding a starter template creates an editable copy; component tests pass.

- [x] **4.10 Week summary view**
  - **Read:** D-25, USER_FLOWS F-15.
  - **Do:** tapping a week in the feed opens `/weeks/:weekId`: title, dates, Eras, counts, a few thumbnails, tags, then one bar per entry (display title, day, media icons, the Loot Drop's star if sealed, D-41). Tapping a bar opens the entry. Leave a slot at the top for the Phase 4 AI summary.
  - **Done when:** component tests cover a mixed week, a week with a sealed entry (its bar shows only the star, the day and the unlock date), and the display-title fallbacks (title → first non-heading line → *Photo* / *Diary page* / *Voice note*).

- [x] **4.11 All-entries timeline and tags UI**
  - **Read:** D-24, D-25, D-26, USER_FLOWS F-16 and F-17.
  - **Do:** `/entries` lists every entry newest first with infinite scroll over `GET /entries`, one row each (display title, date, icons, tags), filterable by tag; a `/tags` page to rename and delete tags.
  - **Done when:** filtering by a tag shows only its unsealed entries; sealed rows show no title or tags; renaming a tag updates everywhere; component tests pass.

- [x] **4.12 Recently deleted screen** (D-30)
  - **Read:** USER_FLOWS F-09 and F-18.
  - **Do:** a delete confirmation that says the entry can be restored for 30 days, and a `/recently-deleted` screen over `GET /entries/deleted` with *restore* and *erase now*, reached from settings and the timeline.
  - **Done when:** component tests cover a normal and a sealed entry in the list; restoring puts the entry back in its week in the feed; *erase now* asks for confirmation; and an entry deleted from the feed shows up in the list.

- [x] **4.13 Photo dump and photo dates** (D-34)
  - **Read:** D-12, D-13, D-17, D-34, USER_FLOWS F-19.
  - **Do:**
    - A *photo dump* action. It reads each photo's own date before shrinking it (with `exifr`, approved on 2026-10-28, D-13) and groups the photos by day in the user's timezone.
    - It creates one backdated entry per day, reusing the capture upload flow; a day with more than 20 photos becomes several entries.
    - Undated photos go into one entry dated today, created with `dateUnknown: true`; the card shows a *date unknown, fix it* badge (D-34).
    - In capture, a single photo's own date is offered as the memory date.
    - Since task 4.6, capture shrinks each photo as soon as it is picked (`shrinkPhoto` in `lib/files.ts`), which drops its date: read the date before that call. Diary pages are shrunk like photos for now; give them the gentler setting TECH_STACK §3 Media describes, by shrinking once the purpose is known.
  - **Done when:** component tests cover:
    - photos from three days becoming three entries
    - a 25-photo day becoming two entries
    - undated photos giving one entry with the *date unknown* badge, which goes once the date is changed
    - a failed upload retried without duplicates (client ids, D-12)
    - the date suggestion for one photo, accepted and dismissed

- [x] **4.14 On this day strip and Era covers** (D-32, D-36)
  - **Do:** an *On this day* row at the top of the feed over `GET /entries/on-this-day`, which moves below the first entry while an Opened row shows (D-41); Era covers as title pages in the feed's sticky headers and on Era pages; and a cover picker in the Era form. Backend first: `GET /entries/on-this-day` leaves out `dateUnknown` entries (D-32), and a `PUT /eras/{id}` that leaves out `coverMediaId` keeps a hidden cover (D-36).
  - **Done when:** component tests cover the strip with and without memories, a cover on its Era's header, and no cover while its entry is sealed; integration tests show a `dateUnknown` entry left out of On this day, and a title-only `PUT` keeping a cover whose entry is sealed (the cover comes back when it opens) while a visible cover left out is cleared.

- [x] **4.15 Soundtrack picker and player** (D-35)
  - **Do:** a soundtrack field on entries, weeks and Eras: paste a Spotify link (turned into a URI), or search through `POST /music/search` when it's available. Spotify's player shows as a placeholder until tapped, and only then loads.
  - **Done when:** component tests cover pasting a link, picking a search result, search being unavailable (paste only), and no request to Spotify before the player is tapped.

- [x] **4.16 Loot Drop extras and the first letter** (D-33)
  - **Read:** USER_FLOWS F-01, F-06 and F-07.
  - **Do:**
    - Suggested unlock dates in the seal dialog: in a month, in a year, and on the next birthday once a birthday is set.
    - *Reply to past you* on an opened Loot Drop, with links both ways.
    - A skippable first letter, sealed for a month, at the end of the first-run screen.
  - **Done when:** component tests cover:
    - each suggested date opening at 09:00 in the user's timezone
    - the birthday choice hidden when no birthday is set
    - a reply showing what it answers
    - skipping the first letter

- [x] **4.17 End-to-end smoke test and CI: frontend**
  - **Do:**
    - A Playwright smoke test: create an entry with a photo, then seal another.
    - A CI frontend job (lint, typecheck, test, build).
    - Check the HEIC→JPEG behaviour on iOS if possible (D-17).
  - **Done when:** Playwright passes locally against Compose and the dev servers; CI is green.

- [x] **4.18 Smaller copies of photos** (D-43)
  - **Read:** D-43, D-17, D-10, D-30, design.md §6.
  - **Do:**
    - Backend first (`/new-migration`, then the media endpoint): `V3__media_copies.sql` adds nullable object keys for the thumbnail and the screen copy on `media`. The upload takes the copies as optional parts of the same multipart request, checks each like the original (D-17), stores them next to it, and deletes them with it (media delete, erase, the 30-day sweep). `Media` responses gain a presigned URL for each copy (`@Schema(nullable = true)`, `ApiDocsContractTest`), never signed while the entry is sealed; then `npm run gen:api`.
    - Capture and the photo dump make the copies with browser-image-compression (480 px and 1600 px on the longest side; WebP stays WebP, the rest become JPEG) and upload them with the photo.
    - Every picture on screen uses the right size (D-43), falling back to the next size up when a copy is missing. The entry view keeps the original.
    - Then close tasks 4.10 and 4.14: re-run their design checks and tick them.
  - **Done when:** upload tests store and presign both copies, store none for a voice note or a photo smaller than a copy, refuse a bad copy type or size, never sign a sealed entry's copies, and remove every file with the photo; component tests show the thumbnail in a cover and a week thumbnail, the screen copy in the swipe and the original in the entry view, with the fallback; `audit.mjs` passes the `images` line (2x or 50 KB, D-43) on `/`, `/weeks/<id>` and an Era page, in light and dark; the slow-phone time to the first photo is measured again and reported; 4.10 and 4.14 are ticked.

### Sprint 4, part 2: UX

The overnight UX run on 2026-12-02 walked the whole Phase 1 app with five reviewers: a senior UX designer, a first-time user, a daily writer on a phone, a benchmark of Memorist: Pocket Journal and Day One, and a motion review. Their findings, merged and ranked, are in [REVIEW.md](ux-review/REVIEW.md); every choice the run made for you is in [its decision log](ux-review/DECISIONS_LOG.md), and the motion is D-44 (DESIGN.md §7). These tasks finish Phase 1 promises the first pass left open (editing an entry, opening one from the feed, feedback after every action) and add quiet motion. None of them changes the README. A task that needs the backend says so. Below, "decision 17" means block 17 of that log; a D- number is in DECISIONS.md, and "#8" is item 8 of REVIEW.md.

**Every task here:** the Sprint 4 rule above (build from DESIGN.md, follow design.md, run `audit.mjs` on each screen changed and quote it at phone and laptop width, in light and dark), plus:
- Every new or changed motion uses the tokens and honours reduced motion: nothing moves, at most a quick fade. Check it with Playwright's `reducedMotion: 'reduce'` and a component test.
- Every new or changed motion gets a short recording: Playwright's `recordVideo` at 375×812, light mode, at most 10 s and 1 MB, saved as `showcase/media/4.N-<moment>.webm`.
- The feed's first JavaScript stays at 200 KB gzip or less (`npm run budget`, from 4.19), layout shift at 0.1 or less, and no motion gives away a sealed entry (D-10).
- Each screen changed is used by keyboard alone.

- [x] **4.19 Motion foundation** (D-44)
  - **Read:** D-44, DESIGN.md §7, design.md (Tokens and §6), REVIEW.md #11, #12, #14, #37 and #48. Check with context7: Tailwind 4 theme variables, Radix's `data-state` exit animations, Vaul and Sonner styling, Embla's `duration`.
  - **Do:**
    - **Tokens** in `src/index.css`, as DESIGN.md §7 lists them: reset `--ease-*`, then the three easings, the four durations, the plain-transition defaults and the keyframe tokens. Replace the comment that says motion is only the twinkle. Teach `tokens.test.ts` that durations have no utility of their own.
    - **The module** `src/lib/motion.ts`, with `motion.test.ts`:
      - `MOTION`, the durations in milliseconds; the test reads `index.css`, as `tokens.test.ts` does, so the two can't drift.
      - `prefersReducedMotion()` (moved from `Swipe.tsx`) and `useReducedMotion()` (`useSyncExternalStore` over the media query).
      - `play(element, keyframes, timing)` over `element.animate`: under reduced motion it drops every movement keyframe and keeps at most a quick fade.
      - `markArriving(id)` and `useArriving(id)`: a one-shot flag in the UI store, so a just-saved, restored or filed entry rises in once and loaded entries never do.
      - `leave(element, commit)`: fade, close the gap, then commit; under reduced motion commit at once.
    - **Reduced motion in one place:** extend the rule in `index.css` to `::view-transition-group(*)`, `::view-transition-old(*)` and `::view-transition-new(*)` (MO-09).
    - **Menus and panels** (MO-01):
      - Radix menus and popovers: `menu-in` on open, `fade-out` on close.
      - Dialogs and alert dialogs: `rise-in` and `fade-out`.
      - The seal panel on a phone: `panel-in` and `panel-out`.
      - Every scrim fades.
    - **Library motion to the tokens:**
      - Vaul's sheet and scrim: 500 ms becomes `panel` in, `base` out.
      - Sonner: 400 ms becomes `panel` in, `quick` out.
      - Embla's arrow and key glide: about 810 ms becomes 300 ms or less, measured.
      - dnd-kit's reorder: the `ease-in-out` token.
    - **Toasts in Instrument Sans:** `font-text` on the toast and its buttons (UX-06).
    - **The feed's first JavaScript** (MO-07): `npm run budget` sums the gzip size of the entry chunk and every chunk `index.html` preloads, and fails over 200 KB. Run it in the CI frontend job after the build.
  - **Done when:**
    - `motion.test.ts` passes. One test proves that under reduced motion `play()` keeps no `transform` keyframe and `leave()` commits at once; it was seen to fail with the check removed.
    - A Playwright test with `reducedMotion: 'reduce'` opens the Write menu, a confirmation dialog and capture, and finds no running animation that changes `transform`. Without it, every animation it finds lasts 300 ms or less.
    - A toast's computed font is Instrument Sans (Playwright).
    - Clips of the Write menu, the capture sheet, a dialog and a toast.
    - `npm run budget` prints the total and passes; `audit.mjs` passes `/` and an entry page at both widths, in light and dark.

- [x] **4.20 Capture: a quick line, and nothing lost**
  - **Read:** D-23, D-25, USER_FLOWS F-02 and F-03, DESIGN.md §4 Write and §7, REVIEW.md #5, #6, #8, #9, #20, #25, #33 and #42, decisions 12, 13, 15, 23 and 33.
  - **Do:**
    - **The caret in the text:** New entry, *Reply to past you* and the first letter open with the caret in the editor, at the end of a restored draft. Photo dump and Diary page keep focus on their first control (DW-01, FT-10, BM-03).
    - **Opening at once:** load the capture code when the Write menu opens, and show the sheet's empty frame while it loads (MO-03). Try a real iPhone if one is at hand; a hidden-input relay for the iOS keyboard is optional (decision 33).
    - **Nothing lost:** Save and *Seal it* while the recorder runs first stop it, add the voice note to the tray, then save (FT-01).
    - **A quicker close:** the sheet closes as soon as the save succeeds. The refetches run on their own, except a backdated save's week, which its toast needs (DW-12).
    - **After a save:**
      - The page jumps (no smooth scroll) so the entry sits under the sticky Era and week line.
      - The entry rises in once (`markArriving`) and takes focus: its article has `tabIndex -1` and is named by its display title and day.
      - A polite live region in the shell says "Saved".
      - A backdated save keeps its toast with *Go there*. A seal keeps its toast, and its sealed card is brought into view the same way (FT-06, DW-04, BM-01, MO-04).
    - **Focus when capture closes** (UX-01, FT-02, DW-10, BM-02):
      - After Cancel, Discard or Escape: the control that opened it (Write, *Write your first entry*, *Write the letter*, *Reply to past you*).
      - After *Keep editing*: the editor.
      - After Save: the saved entry.
      - After a photo dump: its first filed entry, or Write when that isn't on screen.
    - **Closing moves:** the sheet stays mounted until Vaul's close has slid it away, and the laptop dialog fades out (MO-02).
    - **Words:**
      - Discard asks "Discard this entry? It isn't saved yet, so the text, photos and voice notes here will be deleted." (FT-08).
      - A restored draft keeps its own time, and says "Draft from 11:40 pm yesterday" when it isn't today's (DW-06).
      - The laptop's add tile says "Add photos" (UX-21).
    - **Accessibility checks in the smoke tests** (decision 44): install `@axe-core/playwright@4.14.0` as a dev dependency (`npm install --save-exact --save-dev`, from `frontend/`; MPL-2.0, test-only, never shipped). Add one helper in `e2e/` that runs axe with the WCAG 2.1 A and AA rules and fails on a serious or critical violation, and call it in the F-02 and F-03 specs on the feed and in open capture. Record it in D-13's helpers paragraph and TECH_STACK §3.
  - **Done when:**
    - The axe helper passes on the feed and on open capture at both widths, and was seen to fail on a planted unlabelled button.
    - Component tests: the editor has focus when New entry opens; Save while recording keeps the voice note; focus after Cancel, Escape, *Keep editing* and Save; the live region says "Saved"; a restored draft keeps its time.
    - Playwright at 375 px (touch) and 1440 px, in the F-02 and F-03 specs:
      - a quick line takes three taps and typing (Write, New entry, Save);
      - on a week that already holds ten entries, the saved entry is in view and has focus;
      - `document.activeElement` is never `body` after capture closes.
    - Reduced motion: nothing moves. Clips of a save, and of capture closing.
    - `audit.mjs` on `/` and `/?write=entry` at both widths, in light and dark; the budget passes.

- [x] **4.21 Edit an entry, and seal a saved one** (F-09, F-06)
  - **Read:** USER_FLOWS F-06, F-07, F-09 and F-19, D-10, D-23, D-24, D-34, DESIGN.md §6 Entry, API_CONTRACT (`PUT /entries/{id}`, media, seal), REVIEW.md #2, #3, #20 and #27, decisions 16 and 21.
  - **Do:**
    - **Edit** is the entry view's one quiet action, top right, and an item above Delete in the feed's ⋯ menu. On the entry view, Delete moves out of the way: it is no longer the only action under the text, where you pressed it by accident while looking for Edit (decision 59).
      - It opens capture filled with the entry's title, text, date, template, tags, soundtrack and media. The bar says "Edit entry".
      - Save sends `PUT /entries/{id}` with `version` and every field (a full replace), then the media calls for added, removed and reordered items.
      - `409 entry-stale` keeps the text and offers the latest version (D-23).
      - Cancel with changes asks "Discard your changes? Your changes since you opened it will be lost."
    - **Seal as Loot Drop** in the ⋯ menu of an entry that isn't sealed: the seal panel, then `POST /entries/{id}/seal`. A sealed entry keeps only *Extend the seal* and *Delete* (F-07).
    - **The entry view:**
      - An untitled entry shows its date once, as the heading, with no day line above it (decision 16).
      - Its foot says where it lives, each name a link: "In New job. Written from the Trip day template." The week comes from `weeklyLogId`, its Eras from `GET /weeks/{id}`, the template from the user's templates (DESIGN.md §6).
      - A date-unknown entry shows *Date unknown, fix it* on its own page too, with the same date picker (UX-11).
    - The photo dump's "Add words to them later" is now true. Keep it.
  - **Done when:**
    - Component tests: Edit opens filled; a changed caption, an added photo, a removed photo and a reorder all save; a stale version keeps the text; a sealed entry's menu has no Edit; Seal from the menu turns the entry into a sealed card; an untitled entry shows its date once; the foot line links to its week; the badge shows on the entry view.
    - A Playwright spec for F-09: edit a caption and add a photo.
    - By keyboard: ⋯, Edit, change, Save, and focus lands on the entry.
    - `audit.mjs` on a titled, an untitled and a date-unknown entry page at both widths, in light and dark. The budget passes.

- [x] **4.22 The feed: open an entry, and lighter photos**
  - **Read:** DESIGN.md §4 Feed, design.md §3 and §6, D-24, D-32, D-33, D-43, REVIEW.md #1, #10, #15, #26 and #44, decisions 14, 17 and 24.
  - **Do:**
    - **Into an entry** (UX-04, FT-13, BM-06):
      - The entry's title is a link to `/entries/:id`, in `--ink` with no underline. An untitled entry's display-title line is the link.
      - A tap on a photo that isn't a swipe opens the entry at that photo (Embla's `clickAllowed()`).
    - **The first letter** stays, as a card below the first entry, until it is written or skipped (FT-07, decision 14).
    - **Lighter photos** (UX-14, decision 17):
      - `makeCopies` in `lib/files.ts` makes the screen copy fit inside 1000 × 1250 px instead of 1600 px on its longest side. Copies already stored stay.
      - Update D-43 with `/record-decision`, and API_CONTRACT's Media note.
    - **On this day** (BM-05, MO-13):
      - The row stays open for the session (a flag in the UI store).
      - A memory opened from it says "1 year ago" (`meta`, `--ink-2`) under its date, and ends with a *Next from this day* row; the last one leads back to the Journal.
      - The list opens with grid rows and a fade (DESIGN.md §7).
    - **Hover highlights and the hand pointer** (your feedback, decision 60):
      - One base rule in `index.css` gives `cursor: pointer` to every enabled `button`, `a[href]`, `[role=button]`, `[role=menuitem]`, `[role=menuitemradio]`, `[role=tab]`, `summary` and the label of a radio or checkbox. Tailwind 4 dropped the hand from buttons, so it has to come back here.
      - A quiet hover state, from tokens only, on the shared pieces: side-nav items, link rows (Timeline, Eras, week bars, the settings list, Recently deleted), chips, quiet and secondary buttons, menu items, and the feed's title links. A fill of `--surface` or `--raised`, or an underline for a text link; the selected item keeps its own look. Colours change over `--duration-quick`.
      - Hover is never the only sign that something is tappable, and Tailwind's `hover:` already applies only on devices that can hover, so nothing sticks after a tap on a phone. No custom cursor.
      - Write it into DESIGN.md §4 Controls and §7.
  - **Done when:**
    - Playwright at 1440 px: every control in the list above has a computed `cursor` of `pointer`, and hovering a nav item, a Timeline row, a chip and a quiet button changes its computed background or text decoration. At 375 px with touch, a tap leaves no hover fill behind.
    - Component tests: the title and display-title links; a swipe that doesn't open the entry and a tap that does; the letter card after one entry, gone after Skip; On this day still open after Back, "1 year ago" and Next; `makeCopies` sizes for a landscape, a portrait and a small photo.
    - After uploading a 4000 × 3000 landscape photo, `audit.mjs` on `/` passes the images line at both widths, in light and dark (quote the failing line from before too).
    - The keyboard reaches every entry's link. Reduced motion: On this day opens at once. A clip of On this day opening. The budget passes.

- [x] **4.23 Feedback after every action**
  - **Read:** D-23 (G-04), D-30, USER_FLOWS F-06, F-07, F-09, F-10, F-15, F-18 and F-19, DESIGN.md §7, REVIEW.md #5, #7, #8, #23, #24 and #30, decisions 12, 15, 19 and 20.
  - **Do:**
    - **One toaster for the whole app**, mounted on first use, with Sonner kept out of the feed's first JavaScript (a lazy `notify()` in `src/lib`). A toast with an action stays 10 s, pauses while hovered or focused, and has a close button (FT-05, decision 19).
    - **Delete with Undo** (decision 20), from the feed's ⋯ menu or the entry view: the entry leaves through `leave()` (it fades, then its gap closes), and a toast says "Moved to Recently deleted" with *Undo* (`POST /entries/{id}/restore`), which brings it back with a rise-in. From the entry view, the Journal opens first.
    - **Recently deleted:** Restore and *Erase now* use `leave()`; the status line fades in.
    - **Deleting an Era** opens the Eras list, whose status line says "Deleted Tasmania. Its weeks and entries are still in your journal." Navigate from the hook, or remove the Era's query instead of refetching it (UX-02).
    - **Focus** after an action that removes its button or moves to another screen goes to its status line (`tabIndex -1`) or `#main` (decision 15): *Add* in the starter gallery, New Era's Save, Delete on the entry view, *Try again* (UX-01).
    - **Changes made in place** say so in a polite status line, as Tags does: a week closed, reopened or edited ("Week closed. You can still add to it."), an Era saved, a seal extended (UX-08).
    - **Seal words** (UX-10, FT-16):
      - Extending asks "Extend the seal?" with both dates: "It will open on Friday 3 December 2027 at 9:00 am instead of Sunday 3 January 2027, in 365 days." Then it says "Seal extended. Opens Fri 3 Dec 2027."
      - The seal confirmation drops the sentence the panel already said, keeping F-06's date in words and "You can still delete it."
    - **Weeks name their year:** "Filed 3 entries across 2 weeks, starting 10–16 June 2019". A week names its year whenever it isn't this year, in every toast and notice (`formatWeekRange` in `lib/time.ts`) (UX-13).
    - **Accessibility:** run 4.20's axe helper in the new Playwright specs, on each screen this task changes (decision 44).
    - **Delete looks dangerous** (your feedback, decision 61): every Delete, *Erase now*, *Delete Era*, *Delete template* and *Delete tag* that starts a destructive action is `--danger` text (in a menu too), and every destructive confirmation's button is filled `--danger` with a new `--on-danger` text token. Add the token pair to `tokens.test.ts` (4.5:1 in light and dark). Change design.md §7 ("`danger` is for an error message, a destructive action and its confirmation"), DESIGN.md §1 and §4, and record the change to D-40 and D-41 with `/record-decision`. The Undo above stays.
  - **Done when:**
    - Every destructive trigger and confirmation listed above uses the danger styles (a component test per screen), and `tokens.test.ts` passes the `on-danger` pair in both modes.
    - The axe helper passes on `/`, `/eras` and `/recently-deleted` at both widths.
    - Component tests: Undo restores; the Eras list's status line and focus after deleting an Era; each status line; the extend confirmation's two dates; a 2019 week's year in a toast; a toast with an action stays 10 s.
    - Playwright: delete, then Undo, on the feed (F-09); delete an Era (F-10).
    - Reduced motion: a deleted entry is removed at once. Clips of a delete with Undo, and of a restore.
    - `audit.mjs` on `/`, `/eras`, a week, `/recently-deleted`, `/templates` and a sealed Loot Drop page at both widths, in light and dark. The budget passes.

- [ ] **4.24 Photos: ready while you type, and a quicker photo dump**
  - **Read:** D-12, D-17, D-34, D-43, design.md §6, `lib/files.ts`, `saveEntry.ts` and `PhotoDump.tsx`, comlink's `wrap`, `expose` and `transfer` and Vite's module workers (context7), browser-image-compression in a worker (OffscreenCanvas), REVIEW.md #4 and #22, decisions 18 and 44.
  - **Do:**
    - **Prepared when picked** (DW-05): shrink each photo and make its copies as soon as it joins capture's tray, keep the result on the tray item, and redo it only if it is marked as a diary page. Save then only uploads.
    - **Off the main thread, with comlink** (decision 44): install `comlink@4.4.2` (`npm install --save-exact`, from `frontend/`; Apache-2.0). Our own module worker (`new Worker(new URL('./prepare.worker.ts', import.meta.url), { type: 'module' })`) runs the preparation (browser-image-compression and the copies), and capture calls it through comlink's `wrap`, sending the files with `transfer`. Vite bundles the worker, so it loads from the app's own origin and nothing loads from another server (design.md §6). Read each photo's EXIF date before it goes to the worker (D-34). If the worker can't start, stay on the main thread and yield between photos (decision 18). comlink and the worker live in the capture chunk only: the budget must not move. Record comlink in D-13's helpers paragraph and TECH_STACK §3.
    - **Progress** (BM-08, F-03 step 4.2): "Saving… 2 of 5 photos" in the header's polite line, and *Waiting*, *Uploading* or *Saved* under each tile.
    - **The photo dump:**
      - The picker opens straight from the Write menu's tap; *Choose photos* stays for when nothing was picked (DW-08).
      - Photos are prepared while the plan shows, upload two at a time, and the count moves as each is prepared and saved (DW-09).
      - Each plan thumbnail has an options button with *Leave out* (FT-15).
      - Filed entries on screen rise in.
  - **Done when:**
    - Component tests: a photo is prepared once, on pick; a diary-page mark prepares it again; the count; *Leave out*; two uploads at a time, with a retry reusing its client id (D-12).
    - With Chrome's 4x CPU slow-down at 375 px, before and after: Save for one 12 MP photo (was 11.1 to 17.3 s) and filing a six-photo dump (was 43.0 s). No long task over 200 ms after Save, and no request to another host (network log).
    - The build's chunk list shows comlink and the worker outside the feed's first JavaScript, and a component test covers the main-thread fallback when the worker fails to start.
    - Playwright F-03 and F-19 pass. A clip of a dump filing. The budget passes.

- [ ] **4.25 Lists and screens: the small fixes**
  - **Read:** DESIGN.md §6 and §7, design.md §1 and §9, USER_FLOWS F-14, REVIEW.md #32, #34, #38 to #41, #43 and #47.
  - **Do:**
    - **One *Can't reach memoirist* block** on every screen: its title, line and *Try again* (DESIGN.md §6), with no heading such as "Week" while nothing is known. *Try again* refetches every failed query on the screen (UX-12, UX-15).
    - **Outlines** turn into content with a quick fade, only when the outline was shown (MO-11).
    - **Timeline:** the Recently deleted row shows only after the list (MO-08). The chip row ends with 16 px of space and `scroll-padding-inline-end`, so the last chip rests on the gutter (UX-20).
    - **The Recently deleted row** (your nit, decision 62): on a laptop the Timeline no longer shows it, because the side nav already has Recently deleted as its bottom item (design.md §10: a rail never repeats the column). On a phone it stays as the Timeline's very last row, shown only once the last page has loaded, 32 px below the list.
    - **You:** 32 px between sections (UX-16).
    - **Eras:** an Era's dates stay together, and so does its length (UX-17).
    - **Week:** the "In New job" line is a 44 px row (UX-18).
    - **Accessibility:** a Playwright spec runs 4.20's axe helper on `/entries`, `/eras`, an Era, a week, `/settings` and the offline screen (decision 44).
    - **The first letter stays gone** (your answer, 2026-12-08): the letter-to-future-you card (4.22) also hides when the journal already holds a sealed or opened Loot Drop, so anyone who wrote a letter before 4.22 never sees it again. Check it with data the feed already has (the sealed cards and the Opened row), or the smallest query that never counts or shows a sealed entry's content (D-10); in `lib/firstLetter.ts`.
  - **Done when:**
    - The axe helper passes on every screen listed above at both widths.
    - Component tests: the letter card is hidden when the feed holds a sealed Loot Drop, hidden when the Opened row holds one, and shown in a journal with neither (until written or skipped).
    - Component tests: one *Try again* recovers the Timeline when both its queries failed; the fade shows only after the outline; the Timeline's foot row waits for the list.
    - Component tests: no Recently deleted row on the Timeline at laptop width; on a phone, the row is last and shows only after the last page.
    - `audit.mjs` on `/entries`, `/eras`, an Era, a week, `/settings` and an offline screen at both widths, in light and dark. The Timeline's layout shift is 0.01 or less (was 0.063), the week's Era link is 44 px tall, and the last chip ends 16 px from the edge when scrolled to the end.
    - Reduced motion: the outline swaps at once. A clip of an outline turning into the feed.

- [x] **4.26 What the server adds: On this day pictures, Era counts and voice-note lengths** (backend)
  - **Read:** D-10, D-30, D-32, D-36, D-43, design.md §6, API_CONTRACT (On this day, Eras, Media), DATABASE_SCHEMA (`media`), the `/new-endpoint`, `/new-migration` and `/sync-docs` skills, REVIEW.md #29, #45 and #46, decision 22.
  - **Do:** contract first, in API_CONTRACT and DATABASE_SCHEMA, then the code.
    - **On this day** (BM-04, `/new-endpoint`): each row of `GET /entries/on-this-day` gains the first photo's presigned `thumbnailUrl`, built by `EntryMapper.toSummary` (`@Schema(nullable = true)`, `null` for a voice note or a text-only entry). The row draws it in its 40 px tile, keeping the icon as the fallback; fix the stale comment in `OnThisDay.tsx`.
    - **Era counts** (UX-19, `/new-endpoint`): `GET /eras/{eraId}` gains `photoCount` and `voiceNoteCount` for the entries inside the Era's dates, leaving out sealed entries and Recently deleted (D-10, D-30), with the seal clause in the query itself. The title band's stats row shows weeks, entries, photos and voice notes (DESIGN.md §4).
    - **Voice-note lengths** (FT-12, `/new-migration`): `V4__media_duration.sql` (or the next free number) adds a nullable `media.duration_ms`. The upload takes the length the recorder knows; `Media` returns it (`@Schema(nullable = true)`, `ApiDocsContractTest`). The voice note row shows it in `meta` ("0:05"); older notes play as they do now.
    - Then `./gradlew spotlessApply`, `./gradlew build`, `/sync-docs` and `npm run gen:api`.
  - **Done when:**
    - Integration tests, each with a sealed entry, a Recently deleted entry and another user's entry in the data: On this day signs no thumbnail for those and one for a normal photo entry; the Era counts leave them out, and went red with the seal clause removed; a voice note stores and returns its length, and a photo returns `null`.
    - Component tests: the picture in the On this day tile, with the icon fallback; four stats on an Era page; "0:05" on a voice note.
    - `./gradlew build` ends in `BUILD SUCCESSFUL`, and `/sync-docs` finds no drift.
    - `audit.mjs` on `/` (with a memory on this day) and an Era page at both widths, in light and dark. The budget passes.

- [ ] **4.29 Templates written as rich text** (backend; your feedback, decision 63. Built after 4.26 and before 4.27, so the two backend tasks sit together)
  - **Read:** D-05, D-06, D-23, D-26, README Phase 1 (templates, with a starter gallery), API_CONTRACT (Templates), DATABASE_SCHEMA (`templates`), `TemplateForm.tsx`, `starters.ts` and capture's template insertion, the `/new-migration`, `/new-endpoint`, `/record-decision` and `/sync-docs` skills.
  - **Do:** contract first, in API_CONTRACT and DATABASE_SCHEMA, then the code.
    - **The data:** a new migration (the next free number after 4.26's) adds `templates.content_json` (JSONB, not null), fills it from each row's `subheadings` as one `heading` node per prompt in SQL, then drops `subheadings`. The content is validated exactly like an entry's (the TipTap allow-list of D-05, StarterKit and Link only, and its size limit).
    - **The API:** the Template shape replaces `subheadings` with `contentJson`. `POST` and `PUT /templates` send it (a full replace); a malformed document is `400`, too large is `413`, another user's template is `404`.
    - **The starter gallery** (`starters.ts`) becomes TipTap JSON with the same prompts.
    - **Writing a template:** `TemplateForm` uses the same TipTap editor as capture (headings, lists, bold, italic, links), on the lazily loaded Templates route, so the feed's first JavaScript doesn't grow.
    - **Using one:** choosing a template inserts its content above any text already written (D-23). On save, template headings left with nothing under them are still removed (D-06). An entry still records `templateId`, and editing a template never changes an entry (D-06).
    - Update D-06 with `/record-decision`; then `./gradlew spotlessApply`, `./gradlew build`, `/sync-docs` and `npm run gen:api`.
  - **Done when:**
    - Integration tests: the migration turns a template with three prompts into three headings; create, read, update and delete with `contentJson`; `400` for a disallowed node, `413` for too large, `404` for another user's template.
    - Component tests: the template editor saves bold, a list and a heading; choosing a template inserts that content above existing text; an empty template heading is removed on save; a starter adds an editable copy.
    - `./gradlew build` ends in `BUILD SUCCESSFUL` and `/sync-docs` finds no drift.
    - `audit.mjs` on `/templates` and an open template at both widths, in light and dark; the axe helper passes on `/templates`. The budget passes.

- [ ] **4.27 Moving between screens**
  - **Read:** DESIGN.md §3, §4 Shell and §7, design.md §10, React Router's `useNavigationType` (context7), REVIEW.md #13, #16, #28 and #31, decisions 6, 31 and 32.
  - **Do:**
    - **Screen motion** (MO-10, decision 6): the route's container takes `rise-in` on a forward step and `fade-in` (no rise) on Back (`useNavigationType()` is `POP`), keyed by the location. Use fill-mode `backwards`, so nothing stays transformed and sticky and fixed children keep working. The top bar, tab bar and side nav don't move. No view transition.
    - **The back link keeps your place** (BM-07, decision 32): it goes back in history when the page before is the place it names, so ScrollRestoration returns the reader to where they were. Otherwise it links as now.
    - **The laptop's back link** (UX-09, decision 31): inner screens show their back link at the top of the column, with the screen's one quiet action (Edit, Edit week) on the right, as in the round 3 mockup. Write it into DESIGN.md §4 Shell.
    - **The sealed Loot Drop page on a laptop** is one block, at most 640 px wide, centred in the space right of the side nav (UX-07, DESIGN.md §4).
  - **Done when:**
    - Component tests: a forward step rises, Back only fades; the back link goes back after feed → entry and links on a deep link.
    - Playwright: the feed's scroll position survives entry → "← Journal" (was 1800 → 0); a tap straight after a route change acts at once; under reduced motion a route change starts no animation.
    - `audit.mjs` on a week, an entry (open and sealed), an Era and `/templates` at both widths, in light and dark; at 1440 px the sealed block's left and right margins are equal. Layout shift is 0.1 or less on every screen changed.
    - A clip of feed → entry → back.

- [ ] **4.28 Signature moments: a Loot Drop opening, and sealing** (D-44)
  - **Read:** D-10, D-33, D-39, D-41, D-44, DESIGN.md §5 and §7 (the signature moments), `lib/starPath.ts`, `TravellingStar.tsx`, `useUnlockWatch`, Motion for React (`motion/react`: `MotionConfig`, `useAnimate`, `motion` components, `useReducedMotion`; context7), REVIEW.md #19, decisions 5 and 44.
  - **Do:**
    - **A Loot Drop opening, built with Motion** (MO-06, BM-09, decision 44): the first time an opened Loot Drop's page is seen (it is still in the Opened list), the light front travels the rest of the trail to *You*, *You* fills, then the words fade up, as DESIGN.md §7 says. Build it with `motion/react` (installed; no new library) on the lazily loaded Loot Drop page only, under `<MotionConfig reducedMotion="user">`, with durations and easings from `MOTION` and `EASE` in `lib/motion.ts`, placed along the curve by `lib/starPath.ts`. It starts only after the opened entry has arrived, plays once, and a tap or a key skips to the end. Update D-44 and DESIGN.md §7, which say Motion is unused.
    - **On the feed,** when a Loot Drop opens while it shows: the sealed card fades out and the entry fades in where it was; the Opened row arrives with `rise-in`. Quiet, not a signature.
    - **Sealing** (MO-14), the first letter to future you included: after *Seal it*, the new sealed card fades in and its trail draws from the star toward *You*, the light front settling at today's fraction (DESIGN.md §7). The card is in the feed, which can't import Motion (decision 9), so this one uses `play()` from `lib/motion.ts`.
    - The drawing's geometry doesn't change (DESIGN.md §5), and nothing of a sealed entry moves or shows (D-10). If the feed's budget is tight, load the two sequences lazily.
  - **Done when:**
    - Component tests: the opening plays once, and not on a second visit; it doesn't start while the entry is still sealed; a tap skips to the end; under reduced motion no keyframe changes `transform` or a position, and the words fade in over 150 ms.
    - Playwright at 375 px, with an opening mocked by `page.route` (as the motion review did) and a real seal: the moments end within 700 ms and 600 ms; a tap during them acts at once; layout shift stays at 0.1 or less.
    - Clips of both moments. `audit.mjs` on a sealed and an opened Loot Drop page and on `/` at both widths, in light and dark. The budget passes, and the build's chunk list shows `motion/react` only in the Loot Drop page's chunk.

---

## Phase 2: Online, with accounts

### Sprint 5
**Decide first:** Q2 (auth details and the email service), Q3 (account export and deletion), Q4 (PDF library), Q5 (cold starts and background jobs), Q19 (share-link privacy), Q20 (storage and backups), Q21 (devices and sessions) and Q22 (encryption wording). Record each in DECISIONS.md.

- [ ] **5.1 Auth migration and JWT provider.** Apply the V{n} auth migration and add a JWT `CurrentUserProvider` for `prod`. **Done when:** controllers are unchanged; tests prove an unauthenticated request returns `401` and the dev header is ignored in `prod`.
- [ ] **5.2 Register and login screens.**
- [ ] **5.3 Share links.** Hashed tokens, expiry and revoke; a public read-only view with redaction. **Done when:** a test proves a share link to a week containing a sealed entry never exposes that entry's content or media.
- [ ] **5.4 PDF export of a week** (per Q4).
- [ ] **5.5 Account export and deletion** (per Q3), including stored files.
- [ ] **5.6 Production deploy.** Neon, R2 (private bucket), Render (Docker, health check `/actuator/health`), Vercel (with an `/api` rewrite), environment secrets. **Read:** TECH_STACK §2 (Storage). **Also check against the real R2 bucket** (handed on from 3.1): whether uploads work with and without the `WHEN_REQUIRED` checksum setting in `StorageConfiguration`, and whether R2 needs `S3Configuration.chunkedEncodingEnabled(false)`. **Done when:** the deployed app passes the Playwright smoke test and a photo uploads, presigns and deletes against R2.
- [ ] **5.7 Unlock emails** (D-10). An email when a Loot Drop opens, on by default with a setting to turn it off. It needs the email service from Q2 and the job approach from Q5. **Done when:** a test with a fixed `Clock` sends one email per unlocked entry, never before it unlocks and never twice.
- [ ] **5.8 Installable app** (D-31; ask before adding `vite-plugin-pwa`, D-13). A web app manifest, icons and a service worker that caches the app shell, so memoirist installs to the home screen and opens full-screen. Offline writing stays in Phase 5. **Done when:** Chrome's install check passes on the deployed app, and it installs and opens full-screen on an Android phone and through Safari's *Add to Home Screen* on an iPhone.
- [ ] **5.9 App lock** (D-37; the mechanism comes from Q2). An optional lock in Settings: it locks after a few minutes in the background and unlocks with the device's fingerprint, face or passcode (WebAuthn) or a PIN. **Done when:** with the lock on, coming back after the timeout shows only the lock screen until it's unlocked; nothing from the journal shows behind it; and turning it off removes it.
- [ ] **5.10 Yearly letter** (D-32). A yearly date in Settings (the birthday by default), an email and an in-app card at 09:00 on that day, and a letter sealed until the same date next year. **Done when:** a test with a fixed `Clock` sends one email per user per year, on the right day in their timezone and never twice; the card shows only on that day; and the letter opens at 09:00 on the next yearly date.
- [ ] **5.11 Product metrics** (D-38, `/new-migration`). The `product_events` table, events for signing up, creating an entry, sealing a Loot Drop and closing a week (accepting an invite joins in Phase 3), and the five queries in a documented SQL file. **Done when:** tests prove each action records exactly one event with no content, and deleting an account deletes its events.

## Phase 3: Memories with friends

### Sprint 6
**Start after:** Phase 2 (real accounts). Groups need no AI; the shared story comes with the AI in Phase 4 (task 7.17, D-31).
**Decide first:** Q8, Q11 and Q26. Record each in DECISIONS.md, then review the Phase 3 drafts in DATABASE_SCHEMA.md and API_CONTRACT.md.

- [ ] **6.1 Groups, members and the access rule** (`/new-migration`, `/new-endpoint`). Apply the groups migration, add the group endpoints with one membership check that every group endpoint uses, and extend `.claude/rules/security.md` with the membership rule (D-19). **Done when:** tests prove a non-member gets `404` on every group endpoint, a member gets `403` on owner-only actions, the only owner can't leave, and leaving unlinks the member's contributions without deleting their entries.
- [ ] **6.2 Invite links.** Hashed tokens, expiry, revoke and accept. **Done when:** the raw token appears only in the create response, expired, revoked and unknown tokens return `404`, and accepting twice is harmless.
- [ ] **6.3 Contributions, the group feed and starting from an entry** (D-19). **Done when:** tests prove a member reads another member's contribution only through `/groups/**` while `GET /entries/{id}` still returns `404`; a withdrawn contribution disappears from the group while the entry survives; a contribution whose entry is in Recently deleted is left out (D-30); a non-member never gets a presigned media URL; and starting a group from an entry makes that entry its first contribution.
- [ ] **6.4 Group Loot Drops.** **Done when:** tests prove contributing to a locked group needs the matching `confirmUnlockDate` and seals the entry until at least the group's date; nobody, including the author and the group owner, can read a sealed contribution early; the group's date can't move earlier (`409 group-sealed`); and members can see who has contributed but not what.
- [ ] **6.5 Trips as Eras.** **Done when:** joining a dated group creates an Era with the trip's dates in the member's own timeline; it shows only their entries inside those dates (D-22); leaving keeps the Era but unlinks it; and deleting the Era doesn't change membership.
- [ ] **6.6 Groups UI.** Group list and create, a *share with friends* action that starts a group from an entry, invite sheet, group feed with author names, an "Add to group" action on entries (with the unlock-date confirmation for locked groups), a group vault card with a countdown, and the trip Era in the feed. **Done when:** a Playwright flow with two accounts creates a group, invites, has both people contribute, and shows both entries in the group feed.

## Phase 4: The AI biographer

### Sprint 7 (split into 7a, 7b and 7c when planning)
**Decide first:** Q6 (provider, embedding dimension, consent wording). 7c (paper diaries) also needs Q12 (handwriting recognition approach and consent). Help me think needs Q14 (pause length), Q17 (what withdrawing consent deletes) is settled before 7.9, Q23 (summary staleness and status) before 7.3, Q28 (Era summaries for weeks an Era only partly covers) before 7.13, and Q9 (consent for the shared story) before 7.17. Every AI task follows D-39 on hard topics.
**Suggested split (D-21):** 7a = AI foundation and Help me think (7.1, 7.9, 7.10, 7.2, 7.11, 7.12). 7b = summaries, people, search, the shared story and the weekly email (7.3, 7.4, 7.5, 7.13, 7.14, 7.15, 7.16, 7.17, 7.18). 7c = paper diaries (7.6, 7.7, 7.8). Inside 7a, build 7.9 and 7.10 before 7.2. Paper diaries need 7.9 too, because reading a page needs the AI consent.

- [ ] **7.1 AI migration** (pgvector, `ai_metadata`, `ai_summaries`, characters, edges) with the chosen `vector(N)`.
- [ ] **7.2 Help me think: two-option questions** (`/new-migration`, `/new-endpoint`). The `ai_suggestions` table, `POST /suggestions` and `POST /suggestions/{id}/answer` for a saved entry or an unsaved draft, with whitelisted effects. **Done when:** a sealed entry returns `409`; a draft is read without being stored and its cards expire; answering applies the effect once and repeating the same answer is harmless; another user's suggestion is `404`; every question has exactly two options (anything else the model returns is dropped); and the response arrives in under 5 s on typical entries.
- [ ] **7.3 Weekly summary and embedding** via `WeeklyLogClosedEvent` and `@Async`. Closing a week is the only trigger (D-28). **Done when:** tests prove sealed entries are excluded from the summary input, and a week that is still open never gets a summary.
- [ ] **7.4 Cast of Characters and friendship map.**
- [ ] **7.5 Search by word and by feeling** (D-29, `/new-migration`, `/new-endpoint`). The full-text index, `POST /search/words` and `POST /search/feeling`. **Done when:** tests prove sealed entries never match; another user's entries never appear; search by feeling returns only closed weeks; and search terms appear in no URL or log line.

**7c: reading paper diaries (D-20).** Photos of pages already work from Phase 1; this adds the optional "Read this page" step. It doesn't depend on the vector extension.

- [ ] **7.6 Page scans and the transcription provider** (`/new-migration`). Apply the page-transcription migration (`media_transcriptions`; `media.purpose` is already in V1, D-20), add the `TranscriptionProvider` interface with a fake adapter for `local` and `test`, and the one real adapter chosen in Q12. **Done when:** a Testcontainers test applies the migration; the fake adapter takes a transcription from `PENDING` to `READY`; and a provider error ends as `FAILED` with a short reason and no page content in the logs.
- [ ] **7.7 Transcription endpoints** (`/new-endpoint`). **Done when:** tests prove a sealed entry returns `409` and the provider is never called for it (use a spy); another user's entry or media returns `404`; asking again for a pending page returns the existing one; going over the daily limit returns `429`; and deleting the media or the entry removes its transcription.
- [ ] **7.8 Read-a-page UI.** A "Read this page" action on page photos, a progress state, a side-by-side review of the photo and its text, "Use text" (fills the caption and saves with `PUT /entries/{id}`), and a chip to accept the date found on the page. **Done when:** a Playwright flow with the fake provider uploads a page photo, reads it, uses the text and accepts the date, and the feed shows the entry in the right week.

**AI foundation, tags and Help me think (D-21).** Build 7.9 and 7.10 before 7.2.

- [ ] **7.9 AI consent, settings and the feature gate** (`/new-migration`, `/new-endpoint`). `user_settings` (a switch for every AI feature, one for the Wrap up reminder and one for the weekly email), `GET` and `PUT /users/me/settings`, `POST` and `DELETE /users/me/ai-consent`, `DELETE /users/me/ai-data`, and a `FeatureGate` that reads configuration. **Done when:** tests prove every AI endpoint returns `403 consent-required` until consent is given and again after it is withdrawn; turning on a feature that isn't available returns `403 feature-unavailable`; unknown settings keys return `400`; the client can't set `available`; and deleting AI data removes everything derived while leaving entries untouched.
- [ ] **7.10 `AiContentSource` and invalidation.** The single reader of entry text, tags and AI facts for AI, plus the listener that reacts when an entry is edited, sealed, unlocked, deleted or restored (D-30). **Done when:** tests prove sealed entries never come out of the source (and do once unlocked); editing, sealing or deleting an entry deletes the cards that cite it and marks the summaries and profiles built from it stale; and a stale summary is never used as input to another.
- [ ] **7.11 Tag suggestions.** Manual tags already exist (task 3.8, D-26); this adds the `TAG` kind of suggestion, drawn from the user's existing tags first. **Done when:** an AI tag suggestion adds the tag (with `source = AI`) only after the user taps; a suggestion never creates a tag the user didn't accept; and sealed entries get none.
- [ ] **7.12 Help me think UI.** The pause prompt and button in the editor, a two-button question card, tag chips, and the settings switch. **Done when:** a Playwright flow with the fake provider types, pauses, sees the button, taps it, answers a question and accepts a tag; nothing is sent before the tap; and turning the pause prompt off removes it.

**Era summaries and friend profiles (D-21).** Need 7.3 and 7.4.

- [ ] **7.13 Closing an Era: its ritual and its summary** (D-28, `/new-migration`, `/new-endpoint`). `eras.is_closed`, `POST /eras/{id}/close` and `/reopen`, the ritual (a *last word* entry on the Era's last day, and an optional letter sealed for 5 years), and the Era summary built from its weekly summaries. **Done when:** tests prove closing an Era closes its open weeks and writes their summaries before the Era summary; closing sets a missing end date; the last word is an ordinary entry dated the Era's last day; the letter is sealed until 09:00 five years on unless the user picks another date; an Era with nothing to summarise still closes but gets no summary; a stale weekly summary makes the Era summary stale and it is rebuilt; closing or reopening twice is harmless; and deleting the Era deletes its summary.
- [ ] **7.14 Friend profiles** (`/new-migration`, `/new-endpoint`). Stats (mentions, first and last mention, Eras) plus an AI-written profile, made automatically once someone is mentioned in several entries, with rename, notes, hide and merge. **Done when:** tests prove stats come from the database and not the AI; a rebuild never overwrites the user's notes; merging two people moves their mentions and keeps the old name as an alias; hidden people stay out of the map; and another user's character is `404`.
- [ ] **7.15 Era and Cast UI.** An Era page with its summary and a *Close Era* action that says how many weeks are still open, then offers the last word and the letter; a Cast page with profile cards, editing and merging; and the friendship map. **Done when:** component tests cover the empty, stale and failed states (see Q23), and a Playwright flow shows a summary and a profile built with the fake provider.
- [ ] **7.16 Wrap up card and reminder** (D-28). The card at the top of the feed for the latest finished week that's still open and for Eras that have ended, a read endpoint for it (`GET /wrap-up`), and the gentle reminder with its switch. **Done when:** component tests cover a card for last week, a card after a month away, an ended Era, no card when everything is closed, and the reminder showing at most once a week and never when it's switched off.

**The shared story and the weekly email (D-31, D-32).**

- [ ] **7.17 Shared story** (D-19, needs Phase 3's groups). Each member's opt-in (`PUT /groups/{groupId}/members/me`), then a story built from consenting members' contributions. **Done when:** tests prove sealed entries and contributions from members who haven't opted in are excluded from the input; fewer than two contributors returns `409 not-enough-contributions`; and withdrawing, opting out or leaving deletes the stored story.
- [ ] **7.18 Weekly email** (D-32). At 09:00 on Monday in each user's timezone, after a week with entries, an email that points to the week's story or to Wrap up, with no entry content; on by default, with its own switch (7.9). **Done when:** a test with a fixed `Clock` sends one email per user per week, none after an empty week and none when it's switched off, and the email holds no title, caption or summary text.

## Phase 5: On your phone

### Sprint 8
**Decide first:** Q7 (dictation approach), Q13 (bulk notebook import), Q24 (voice-note transcription) and Q25 (writing time). Installing the app came earlier, in task 5.8 (D-31).

- [ ] **8.1 Offline capture** with Dexie plus a sync queue (client UUIDs, idempotent creates).
- [ ] **8.2 Voice-to-text dictation.**
- [ ] **8.3 Inline photo node in TipTap** (stores a `mediaId`); extend the backend content allow-list to match.
- [ ] **8.4 Zine export.**
- [ ] **8.5 Scan mode** (D-20). A camera screen for diary pages: edge detection, crop, straighten and brighten, "add another page", and a file-picker fallback. Pages are saved as JPEG (D-17), uploaded with `purpose = PAGE_SCAN`, and ride the offline queue from 8.1, which means uploads must be safe to retry (extend D-12 with an optional client-supplied media `id` when 8.1 is planned). Ask before adding an image-processing library. **Done when:** on a phone, two photographed pages end up as one backdated entry with two page scans; the same flow works offline and syncs later; and the file-picker path works without a camera.
- [ ] **8.6 Unlock notifications** (D-10). An opt-in push notification from the installed PWA when a Loot Drop opens. **Done when:** on a phone with the app installed and notifications allowed, an entry sealed a few minutes ahead produces one notification when it opens.

## Phase 6: Looking back with you

### Sprint 9
**Start after:** Phase 4 (the AI layer, weekly summaries and Era summaries). It is independent of Phases 3 and 5.
**Decide first:** Q15 (paid features), Q16 (how often insights appear, and where) and the mood part of Q25. Record each in DECISIONS.md, then review the Phase 6 drafts in DATABASE_SCHEMA.md and API_CONTRACT.md.

- [ ] **9.1 Entry embeddings and retrieval** (`/new-migration`). `entry_embeddings`, and a `Retriever` that searches only the caller's own entries and summaries. Sealed entries are never embedded and are removed when sealed. **Done when:** tests prove results never include another user's data, sealed entries or stale summaries; an entry that unlocks becomes searchable; and a multi-user test shows per-user results aren't cut short by the vector index.
- [ ] **9.2 Proactive insights** (`/new-endpoint`). Pattern spotters, growth reminders and "last time you felt like this", as cards with sources, a weekly cap, duplicate protection, and feedback and dismiss. **Done when:** tests prove a card always cites at least one source; nothing is made without opt-in; the weekly cap and `dedupe_key` hold; and a dismissed insight doesn't come back.
- [ ] **9.3 Highlight reels** (`/new-endpoint`). On request and when an Era is closed. A reel stores entry IDs only and is built through `EntryMapper` when it is read. **Done when:** a test proves an entry sealed after the reel was made disappears from it, and a photo-only entry still appears.
- [ ] **9.4 Writing coach.** Off by default, behind a switch and the `FeatureGate`, with a daily cap, and most requests return nothing. **Done when:** tests prove nothing is sent while the switch is off, going over the cap returns `429`, a low-scoring draft returns an empty list, and a card can be dismissed with feedback.
- [ ] **9.5 Insights UI.** An insights inbox, reels, the coach card in the editor, and settings for each switch and the weekly cap. **Done when:** a Playwright flow with the fake provider shows an inbox card with its sources, dismisses it, and opens a reel.
- [ ] **9.6 Predictions.** A sealed yes-or-no question to future you ("Still at this job in a year?"), built on Loot Drops (D-10). When it opens, the user answers again and sees whether they were right, with a running score. Settle how it's scored and shown in a D-entry when Sprint 9 is planned. **Done when:** a prediction stays sealed like any Loot Drop until it opens, and the score counts only predictions that have opened and been answered.
- [ ] **9.7 A gift of memories.** A highlight reel of the user's moments with one person (9.3, the Cast of Characters), turned into a page they can share with an expiring link (5.3), for example for that person's birthday. **Done when:** sealed and deleted entries never appear on the shared page, and revoking the link takes it down.
- [ ] **9.8 Year in review.** Each December, a page of the year's chapters, people and best photos, built on highlight reels (9.3), plus a card to share that shows no private content. **Done when:** sealed and deleted entries never appear, and the shareable card holds only counts and the year.
