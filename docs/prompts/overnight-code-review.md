# Prompt: the overnight code and performance review (Sprint 4, part 3)

Reviews memoirist's code after the UX pass: correctness, structure, tests, performance, bundle size and security, frontend and backend. A second agent checks every finding before it counts. It then fixes the clear ones on a new branch, one task at a time with a test that fails first. It runs unattended and never waits for you; anything that needs a design choice goes in a decision log with simple pros and cons.

**Before pasting:**
1. The UX pass ([overnight-ux-polish.md](overnight-ux-polish.md)) has finished, and `phase-1-sprint-4-part2-ux` is pushed (PR #5). Ideally you've looked at its PR first, so this review starts from code you accept.
2. No other session is working in this folder, and the working tree is clean.
3. Docker Desktop is running. The laptop is plugged in with its lid open, and Windows sleep is set to *Never*.
4. Optional: to let it add a dev tool (for example a bundle analyser) without a click, loosen `npm install` for the night as step 4 of the UX prompt describes, and put it back in the morning. Without that, it uses only what's installed.
5. Start a **new session in auto mode** with the `learn-later` output style, and paste everything below the line.

**If it stopped early:** paste `Continue the overnight code review in docs/prompts/overnight-code-review.md from where docs/OVERNIGHT_REPORT.md says it stopped. Skip any step already done.`

---

Run memoirist's overnight code and performance review: find what's wrong or weak in the code, check each finding, and fix the clear ones on a new branch. **Use a workflow** for the review and for the fixes. I'm asleep: never ask me anything and never wait for me. Where you would have asked me, decide, and write it in the decision log.

## What I've already decided
| Topic | My answer |
|---|---|
| Branch | `phase-1-sprint-4-part3-review`, cut from `phase-1-sprint-4-part2-ux`, with PR #6 stacked on PR #5 |
| What it does | Reports, then fixes the clear findings. A finding that needs a product or design choice is not fixed: it goes in the decision log with pros and cons |
| Scope | Frontend and backend code, tests, build and CI. Not the look or the flows: the UX pass did those |
| Tracking | Fix tasks continue the numbering after the UX tasks, in a new "Sprint 4, part 3: code review" section of `docs/SPRINT_PLAN.md`, each with a journal entry, a spec review and its own commit |

## Skills and tools to use
If an agent in the workflow can't load a skill with the Skill tool, it reads that skill's `SKILL.md` and follows it.

| When | Use |
|---|---|
| Writing each workflow script | The `workflow-authoring` skill |
| The security reviewer | The `security-review` skill on this branch: its pending changes against `main` cover the whole Phase 1 stack |
| One more finder | The `code-review` skill at **`high`** on PR #4 and on PR #5, each run's findings checked by the skeptics like any other. Never `max` or `ultra`: those are the costliest levels, for me to start myself |
| Any library API you aren't sure of (Spring Boot 4, Hibernate 7, Jackson 3, Testcontainers, React 19, TanStack Query 5, React Router 8, Vite, Playwright) | context7: load `mcp__context7__resolve-library-id` and `mcp__context7__query-docs` with ToolSearch, and quote what you relied on |
| Docs drift | `/sync-docs` |
| Each fix | The `/implement-task` process, `/new-migration` and `/new-endpoint` for backend changes, `/record-decision` for any decision, and the `spec-reviewer` agent |
| Not at all | The `simplify` skill: it applies its fixes directly and would skip the red-first task process. Its ideas may go into a finding |

## Usage limits
The same rules as the UX pass ([overnight-ux-polish.md](overnight-ux-polish.md), *Usage limits*, including the 30-minute safety net that resumes a stopped run from cache): the weekly window current at the start may be used to 100%, later ones stop at 90%, and every check is logged in `docs/OVERNIGHT_REPORT.md`. Ask the app to keep the computer awake.

## Step 1: preflight (stop only if one fails)
Same as the UX pass. Also: `phase-1-sprint-4-part2-ux` is checked out, pulled and clean, and `cd backend && ./gradlew build` ends in `BUILD SUCCESSFUL`. Create `phase-1-sprint-4-part3-review` from it and push it.

## Step 2: the review (one workflow run)
Load the `workflow-authoring` skill first. Run these reviewers in parallel, each over the whole codebase, each returning structured findings: id, file:line, severity (blocker, major, minor), the category, the evidence (a command and its output, a failing test, a query count, a measurement), the fix, and its size.

| Reviewer | Looks for |
|---|---|
| Invariants | Anything that could break CLAUDE.md's non-negotiables: a sealed entry's content, count or signed URL leaking (D-10), a lookup not scoped to the user, a Recently deleted entry showing (D-30), a time computed in the wrong zone, a full-replace `PUT` that drops a field, HTML rendered from content |
| Backend correctness | Transactions, locks (`FOR SHARE`), races, error mapping, validation gaps, N+1 queries (count them with Hibernate statistics), missing indexes (`EXPLAIN` on the sample data), migrations, logging that could hold user text |
| Frontend correctness | Cache keys and invalidation, stale presigned URLs, race conditions between mutations, effects without cleanup, memory leaks, error boundaries, the lazy routes |
| Tests | Rules with no test, tests that pass when their rule is removed (break the rule on purpose and watch), flaky tests (run the suites three times), and slow tests |
| Performance | Backend: query counts and timings on the sample data. Frontend: the bundle (the feed's first JavaScript, each lazy chunk), renders per interaction, LCP and layout shift with `audit.mjs --slow`, image loading against D-43 |
| Security | OWASP Top 10 against this code, headers and CSP readiness for Phase 2, the dev header only in `local` and `test` (non-negotiable 7), file upload checks (D-17), `npm audit` and the Gradle dependency tree, secrets in the repo or logs |
| Structure | Code copied in several places (for example create-with-client-id), dead code, names that mislead, files doing too much, comments that no longer match, and drift between the code and API_CONTRACT, DATABASE_SCHEMA and TECH_STACK (the `/sync-docs` checks) |

Then, for every blocker and major finding, **three skeptics try to refute it**, each from a different angle: does it reproduce, is it really wrong under the docs that win (D-27), and is the fix safe. It counts only when at least two can't refute it. Minor findings get one check.

A synthesis agent then:
1. Writes `docs/code-review/REVIEW.md`: the confirmed findings, ranked, with the evidence, plus the ones refuted and why (so they aren't raised again).
2. Turns the clear fixes into tasks in a new "Sprint 4, part 3: code review" section of `docs/SPRINT_PLAN.md`, numbered on from the last task. Each has **Read**, **Do** and **Done when**. Group related fixes, and put the blockers first.
3. Puts every finding that needs a choice from me in the decision log, not in a task.

## Step 3: fixing (one workflow run per task)
Use the same workflow script as the UX pass (find it with Glob at `~/.claude/projects/*memoirist*/*/workflows/scripts/memoirist-sprint4-build-*.js`), with this branch, its base and the new tasks. One task per run, reading the usage between tasks.

**Each fix:**
1. **Red first:** write the test that shows the problem, and see it fail.
2. Then fix it, and see the test pass.
3. Pass the same gates as Sprint 4: the frontend checks; the full backend build for any backend change; `audit.mjs` for any screen touched; the sealed, deleted and other-user data in any entries test; the `spec-reviewer`; docs synced; a journal entry; ticked, committed as `Sprint 4.N: <summary>` and pushed.
4. Add one practice block per task where it fits, for example the test that caught the bug.

**Never:**
- read `.env`, run `docker compose down`, edit a committed migration, push to `main`, force-push, or merge a pull request
- stage `.claude/settings*.json`
- touch the `memoirist-journal` Docker project or its ports (5433, 8334, 8081, 5174)
- change the README
- change a decision in DECISIONS.md without logging it

## The decision log
Keep `docs/code-review/DECISIONS_LOG.md` up to date, committed with each task. One block per decision: the question I would have been asked, what you chose and why in a sentence or two, the pros, the cons, and what I'd say to change it.

## Step 4: wrap-up
1. Write `docs/build-journal/sprint-4/CODE_REVIEW.md`: what the review found by category, what was fixed and in which task, what was refuted, what's left, and the lessons. Add it to `docs/build-journal/README.md`.
2. Push, then open PR #6 from `phase-1-sprint-4-part3-review` into `phase-1-sprint-4-part2-ux`, as a draft if any task needs attention or the run stopped early.
3. Stop every server you started, and delete every check-in you created.

## Running log
Keep a **Sprint 4, part 3: code review** section at the top of `docs/OVERNIGHT_REPORT.md` up to date, committed with each task.

## The report in the chat (at the end)
1. Each task, its commit, and done or needs attention; then the PR link.
2. The findings by severity: how many were found, confirmed, refuted and fixed.
3. **The decision log, short:** each question, what you chose, one pro and one con.
4. **Usage:** the pauses, the largest task's cost, the weekly percentage at the end.
5. **Needs my attention**, and **practice blocks** (file:line and what each teaches).
6. The merge order: PR #1 to #5, then #6.
