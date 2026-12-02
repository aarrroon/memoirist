# Prompt: the overnight UX pass (Sprint 4, part 2)

Reviews the whole Phase 1 app as a senior UX designer and as two kinds of end user, decides what to change, and builds it: quieter, clearer screens, and motion that helps without showing off. It runs unattended from start to finish and never waits for you. In the morning you get a decision log (every question it would have asked you, what it chose, and simple pros and cons), before-and-after screenshots, short recordings of the motion, a private summary page and a draft showcase page for GitHub Pages.

**Before pasting:**
1. Sprint 4 is committed and pushed on `phase-1-sprint-4` (PR #4), including this prompt, and the working tree is clean before step 4.
2. No other session is working in this folder.
3. Docker Desktop is running. The laptop is plugged in with its lid open, and Windows sleep is set to *Never* while plugged in.
4. **Let `npm install` run without a click, for tonight only.** A project `ask` rule always beats an `allow` rule, even in auto mode, so adding an allow rule alone isn't enough ([Claude Code permissions](https://code.claude.com/docs/en/permissions)):
   - In `.claude/settings.json`, delete the two lines `"Bash(npm install*)",` and `"Bash(npm uninstall*)",` from the `ask` list. Don't commit this; the run never stages that file.
   - In `.claude/settings.local.json`, add `"Bash(npm install *)"` and `"Bash(npm uninstall *)"` to `permissions.allow`.
   - **In the morning,** put them back with `git restore .claude/settings.json`, and remove the two lines from `settings.local.json`.
5. If your app offers *continue when the usage limit resets* ([WORKFLOW.md §5](../WORKFLOW.md#5-overnight-runs)), turn it on. The prompt's own check-ins work without it.
6. Start a **new session in auto mode** with the `learn-later` output style, and paste everything below the line.

**If it stopped early:** start a new session the same way and paste:
`Continue the overnight UX pass in docs/prompts/overnight-ux-polish.md from where docs/OVERNIGHT_REPORT.md says it stopped. Skip any step already done.`

---

Run memoirist's overnight UX pass: review the whole Phase 1 app, decide what to improve, and build it on a new branch. **Use a workflow** for the review and for the building. I'm asleep for the whole run: never ask me anything and never wait for me. Where you would have asked me, decide, and write the question and your answer in the decision log (below).

## What I've already decided
| Topic | My answer |
|---|---|
| What the run does | Review, decide and build everything, unattended |
| Motion's feel | Quiet everywhere (about 150 to 250 ms, fades and small slides, no bounce), plus one or two signature moments that earn a little more |
| Where motion should help | All four: feedback after actions (save, seal, delete, restore, filing a photo dump); lists changing (an entry appearing or leaving, reordering, outlines turning into content); moving between screens (feed to entry, week or Era and back); signature moments (a Loot Drop opening, the first entry, sealing a letter to future you) |
| The review | The whole app, UX first: every Phase 1 screen and flow, clarity, friction, copy, empty and error states, phone and laptop, accessibility, and where motion helps. Code only where it hurts the experience (a separate prompt reviews the code later) |
| Whose eyes | A senior UX designer, a first-time user, and a daily writer on a phone |
| Benchmarks | **Memorist: Pocket Journal is the main one**: ours should match its strengths and be better ([COMPETITOR_NOTES.md §11](../product/COMPETITOR_NOTES.md), [FEATURE_REVIEW.md §5](../product/FEATURE_REVIEW.md)). Don't confuse it with memoirist, this app. Then Day One (COMPETITOR_NOTES §1) |
| Branch | `phase-1-sprint-4-part2-ux`, cut from `phase-1-sprint-4`, with PR #5 stacked on PR #4 |
| What may change | Frontend and backend. Small features that fit an existing Phase 1 promise in the README are allowed (for example a quicker one-line entry, which is still "entries with text"). Anything that would change the README is listed, never built |
| New libraries | Allowed without asking me, under the library rules below |
| Tracking | The work becomes tasks 4.19 onwards in a new "Sprint 4, part 2: UX" section of `docs/SPRINT_PLAN.md`, each with a build-journal entry, a spec review and its own commit |
| Morning | A decision log with pros and cons, before-and-after screenshots, short recordings committed to the repo, a private summary page, and a static showcase page ready for GitHub Pages |

## Skills and tools to use
If an agent in the workflow can't load a skill with the Skill tool, it reads that skill's `SKILL.md` and follows it.

| When | Use |
|---|---|
| Writing each workflow script | The `workflow-authoring` skill |
| Any library API you aren't sure of, in the review, the synthesis and the building (Motion's `motion/react`, React Router 8's view transitions, the View Transitions API, Playwright's `recordVideo` and `reducedMotion`, Tailwind 4, TanStack Query 5) | context7: load `mcp__context7__resolve-library-id` and `mcp__context7__query-docs` with ToolSearch, and quote what you relied on in the journal |
| The UX designer's review | The `ui-ux-pro-max` skill as a checklist for UX, interaction, animation and accessibility. Where it disagrees with `docs/design/DESIGN.md` or `.claude/rules/design.md`, ours win |
| The review and the motion spec | The `taste-skill:design-taste-frontend` skill, **only** its review of an existing app screen (`inspect.mjs <url> --app`, its critique guide) and its `references/motion.md` recipes and reduced-motion patterns. **Never** let it deal a new direction, palette or type: the look is chosen (D-41). Its rule that motion must be "more than one fade" doesn't apply here: our quiet budget wins |
| Not at all | `frontend-design:frontend-design` (it chooses a new look, and ours is chosen) |
| Each task | The `/implement-task` process, `/new-migration`, `/new-endpoint` and `/sync-docs` for backend work, `/record-decision` for any decision, and the `spec-reviewer` agent |
| The summary page | The `artifact-design` skill, then the `artifact-capabilities` skill before publishing: the page declares the `assets` capability, so the recordings can be uploaded to it |

## Usage limits
Read both limits with `mcp__ccd_session_mgmt__get_usage` (`plan.windows`: "5-hour limit" and "Weekly · all models", each with `percentUsed` and `resetsAt`).

| Check | Rule |
|---|---|
| The weekly window that's current when the run starts | It may be used to 100%. If it runs out, wait for its reset and carry on |
| Every later weekly window | At 90% or more, start no new task: run the wrap-up and leave the rest for another night. The last 10% is for my daytime work |
| The 5-hour window | Don't wait for it before starting a task. If it runs out mid-task, the safety net resumes the run after the reset |
| Log | A row in the Usage table of `docs/OVERNIGHT_REPORT.md` for every check: the time, both percentages, and what you did |

**Safety net:** right after the preflight, create a recurring check-in with CronCreate every 30 minutes (off the :00 and :30 marks). Each time it fires: if a workflow run is going (its `subagents/workflows/<run id>` folder was written in the last 15 minutes), do nothing; if a run stopped because an agent returned nothing and the limit that stopped it has reset, resume it with `resumeFromRunId` and the same arguments, so finished agents replay from cache; if no run is going, carry on with the next step of this prompt. Never restart a task by hand, and never `git reset`, `git checkout --`, `git clean` or `git stash` half-done work: the resumed agent carries on from it. Delete every check-in you created when the run ends. Ask the app to keep the computer awake for the run.

## Step 1: preflight (stop only if one fails)
If any of these fails, write which one and why at the top of the report section below, tell me in the chat, and stop. Nothing can be checked without it.
- `java -version` reports 25. `docker info` succeeds, and `docker compose up -d` brings the dev Postgres and SeaweedFS up healthy.
- `gh auth status` is logged in. `.env` exists (check that it exists; never read it).
- `phase-1-sprint-4` is checked out, pulled, and clean apart from `.claude/settings.json` (my edit for tonight; leave it unstaged). Create `phase-1-sprint-4-part2-ux` from it and push it.
- No other session in this folder is running (list my sessions).
- `npm install` works without a prompt: check that `.claude/settings.json` no longer lists it under `ask`. If it still does, carry on without new libraries, and say so in the report.
- `cd frontend && npm ci && npm test && npm run lint && npm run typecheck && npm run build` passes, and `npx playwright test` passes with the backend running.

## Step 2: the review (one workflow run)
Load the `workflow-authoring` skill first. Start the backend (`local` profile, `--memoirist.sample-content=true`) and the Vite dev server in the background. Take **before** screenshots of every screen first, at 375 px and 1440 px in light and dark, into `docs/build-journal/sprint-4/screens/ux-before/`, so every later change has its baseline.

Then run these reviewers in parallel. Each walks the app for real in Playwright (touch emulation at 375×812, and 1440×900), with the flows in `docs/USER_FLOWS.md` (F-01 to F-19), and returns structured findings:

| Reviewer | Looks at |
|---|---|
| Senior UX designer | Every screen and flow: hierarchy, clarity, consistency with `docs/design/DESIGN.md` and `.claude/rules/design.md`, copy (PRD §3 words), empty, loading and error states, feedback after every action, phone against laptop, accessibility (focus, labels, contrast), and the round 3 mockup's screenshots |
| First-time user | F-01, F-02, F-03, F-06 and F-19, narrated aloud as someone who has never seen the app: what they expect, where they hesitate, what they misread, what delights them |
| Daily writer on a phone | Capture at 375 px: count the taps and seconds to save a one-line entry, an entry with a photo, and a photo dump. Find every step that slows a quick entry. Memorist's bar is a line logged in seconds |
| Benchmarks | Memorist first, then Day One. Read COMPETITOR_NOTES §1 and §11 and FEATURE_REVIEW, then their public App Store listings, screenshots and help pages on the web (never sign in, never install). List the UX and motion patterns worth adopting inside Phase 1's scope, and where memoirist should do better |
| Motion | The four areas I chose: what moves today (DESIGN.md §7 allows only the star's twinkle, menus and panels, and the swipe), where motion would help, and a draft spec: each moment, what moves, duration, easing, and its reduced-motion version |

Every finding has: an id, the screen or flow, severity (high, medium, low), evidence (steps and a screenshot path), the recommendation, its size (S, M, L), its area (flow, copy, layout, motion, feedback, accessibility, performance), whether it needs the backend or a new library, and whether it fits Phase 1 as the README promises it. A second agent tries to refute each high-severity finding before it counts.

A synthesis agent then:
1. Writes `docs/ux-review/REVIEW.md`: the findings, merged and ranked, with what each reviewer saw.
2. Writes the motion spec into `docs/design/DESIGN.md` §7, and records it as a new D-entry in `docs/DECISIONS.md` (the `/record-decision` process) marked *"chosen by the overnight UX run on <date>, for the user to review"*. The spec lists:
   - each moment
   - the duration and easing tokens (added to `src/index.css` as tokens)
   - what reduced motion does instead (no movement; at most a quick fade)
   - the one or two signature moments
   - the budget: nothing over 300 ms except the signature moments, nothing that delays input, and no layout shift
3. Turns the backlog into tasks **4.19 onwards** in a new "Sprint 4, part 2: UX" section of `docs/SPRINT_PLAN.md`, each with **Read**, **Do** and **Done when**:
   - Aim for 6 to 10 tasks.
   - Group small fixes by screen.
   - Put the shared motion foundation first: the tokens, one small module built on Motion or the View Transitions API, and reduced-motion handling.
   - Put the signature moments last.
   - Leave out anything that doesn't fit Phase 1. It goes in the report as an idea.
4. Starts the decision log (below) with every choice it made.

## Step 3: building (one workflow run per task)
Start from the Sprint 4 workflow script, which worked: find it with Glob at `~/.claude/projects/*memoirist*/*/workflows/scripts/memoirist-sprint4-build-*.js`. Keep its shape (per task: a builder, the `spec-reviewer`, a fix step when there are blocker or major findings, a close-out) and its history file. Change the branch, the base, the task table and the gates as below. Run **one task per workflow run**, in order, reading the usage between tasks.

**Each builder** follows the `/implement-task <id>` process unattended, in the `learn-later` style, with one or two practice blocks (`TODO(human) PRACTICE` with the answer in a marked block). Good ones here:
- a motion hook that honours reduced motion
- a View Transition around a route change
- a test that proves reduced motion removes movement

Never put one in a generated file, a config file or a migration.

**Gates, before a task counts as done:**
1. Every **Done when** item is checked by running something, with the decisive output quoted.
2. `cd frontend && npm test && npm run lint && npm run typecheck && npm run build` pass, and so does `npx playwright test` when a flow changed. If the backend changed: the `/new-migration` and `/new-endpoint` processes, tests whose data holds a sealed entry, a Recently deleted entry and another user's entry, `./gradlew spotlessApply` then `./gradlew build` ending in `BUILD SUCCESSFUL`, `/sync-docs`, and `npm run gen:api`.
3. **Screens:** every screen the task changed:
   - passes `node docs/design/explorations/tools/audit.mjs <url>` at both widths, in light and dark ("No check failed")
   - is used by keyboard alone
   - is tried with reduced motion, and nothing moves but quick fades
   - gets **after** screenshots beside the before ones: `docs/build-journal/sprint-4/screens/4.N-<screen>-after-{light,dark}.png`
4. **Motion:**
   - Durations and easing come from the tokens.
   - Under reduced motion, no element moves (check with Playwright's `reducedMotion: 'reduce'`, and with a component test).
   - Layout shift stays at 0.1 or less.
   - The feed's first JavaScript stays at 200 KB gzip or less (measure it as task 4.12 did).
   - Input is never blocked by an animation.
5. **Recordings:** each new or changed motion gets a short clip recorded with Playwright's `recordVideo` at 375×812, in light mode, at most 10 seconds and 1 MB, saved as `showcase/media/4.N-<moment>.webm`. The journal entry links it.
6. No sealed content shows anywhere, and no motion gives away a sealed entry (D-10).
7. The `spec-reviewer` subagent reviews the change; fix every blocker and major finding.
8. Docs change with the code: `DESIGN.md` for any look or motion, `DECISIONS.md` for any decision, and `TECH_STACK.md` and D-13 for any library.
9. The build journal entry `docs/build-journal/sprint-4/4.N-<name>.md` follows `docs/build-journal/TEMPLATE.md`, with the decisions and their alternatives and everything that went wrong.
10. Tick the task in `docs/SPRINT_PLAN.md`, update CLAUDE.md's Current focus, add the task's decisions to the log, then commit as `Sprint 4.N: <summary>` with no Claude attribution, and push `phase-1-sprint-4-part2-ux`.

**Library rules** (you may install without asking me):
- Install only for something Motion, the View Transitions API or what's installed can't do well. Say why in the journal.
- Use a well-maintained package with a licence such as MIT, at a release at least two weeks old.
- `npm install --save-exact`, run from `frontend/`.
- Check its effect on the feed's first JavaScript budget.
- Record it in D-13's helpers paragraph and TECH_STACK §3 in the same commit, and list it in the decision log.
- Never remove a library another part of the app uses.

**Never stop for these; work around them and note them:**
| Situation | What to do |
|---|---|
| The usage limit | Follow the usage rules |
| A question you'd ask me | Decide, and write it in the decision log |
| An open question (Q-x) or flow gap (G-xx) | Use its documented default and list it |
| Two docs disagree | README wins on what and when, DECISIONS.md on how (D-27). Follow the winner and list it |
| A change that would need the README | Don't make it. List it with your reasons |
| Tests still failing after 3 attempts | Commit with `[needs-attention]` at the end of the title, record the failure, and carry on |
| A push or `gh` command fails | Keep working, retry at the end, and list it |

**Never:**
- read `.env`, run `docker compose down`, edit a committed migration, push to `main`, force-push, or merge a pull request
- stage `.claude/settings.json` or `.claude/settings.local.json`
- touch the `memoirist-journal` Docker project, my real journal, or its ports (5433, 8334, 8081, 5174). Use only the dev stack and its sample content
- put real journal content, `.env` values or presigned URLs into screenshots, recordings, the showcase or the summary page

## The decision log
Keep `docs/ux-review/DECISIONS_LOG.md` up to date, and commit it with each task. One block per decision, in plain words:
- **The question** I would have been asked
- **What you chose**, and your thinking in one or two sentences
- **Pros** and **Cons**: a short list each
- **To change it:** what I'd tell the next session

## Step 4: wrap-up (after the last task, or when the weekly limit says stop)
1. Write `docs/build-journal/sprint-4/UX.md`: what the review found, what was built and in which task, the motion system (a Mermaid diagram of the tokens, the motion module and where each moment is used), before-and-after pairs for each screen, the recordings, and the lessons. Add it to the table in `docs/build-journal/README.md`.
2. **Showcase page for GitHub Pages:**
   - Build `showcase/index.html`: one static page, no external requests, the fonts served from `showcase/` itself, and our tokens and look. It shows the app's main screens, the before-and-after pairs and the recordings, with one line on each.
   - Add `.github/workflows/pages.yml`. It runs **only on `workflow_dispatch`**, copies the chosen screenshots from `docs/build-journal/sprint-4/screens/` into the site at build time (so the repo holds them once), and deploys with the official Pages actions, pinned to full commit SHAs. It publishes nothing until I run it.
   - In the report, give me the steps to turn Pages on (Settings → Pages → Source: GitHub Actions) and run it. Everything on it is public, so sample content only.
3. **Summary page:** load the `artifact-design` and `artifact-capabilities` skills, and publish one private Artifact that declares the `assets` capability: the top findings, what changed, the decision log, the before-and-after pairs and the recordings (uploaded to its asset store and referenced by the URLs the upload returns), readable on my phone.
4. Push, then open PR #5 from `phase-1-sprint-4-part2-ux` into `phase-1-sprint-4`. Make it a draft if any task needs attention or the run stopped early. Its description links the review, the decision log, `UX.md` and the summary page.
5. Stop every server you started, and delete every check-in you created.

## Running log
Keep a **Sprint 4, part 2: UX** section at the top of `docs/OVERNIGHT_REPORT.md` up to date, and commit it with each task: the preflight, one line per task (done or needs attention, with its commit), the Usage table, the assumptions, and what needs my attention.

## The report in the chat (at the end)
1. A table: each task, its commit, and done or needs attention; then the PR, the summary page and the showcase link.
2. The five most important findings, and what was done about each.
3. **The decision log, short:** every question you would have asked me, what you chose, and one pro and one con each, most important first.
4. **Usage:** the pauses, the largest task's cost, and the weekly percentage at the end.
5. **Needs my attention:** failing tests, libraries you added, README changes you'd suggest, ideas outside Phase 1, and what to put back (`git restore .claude/settings.json` and `settings.local.json`).
6. **Practice blocks:** file:line and what each teaches.
7. **What's left**, and the merge order: PR #1 to #4, then #5.
