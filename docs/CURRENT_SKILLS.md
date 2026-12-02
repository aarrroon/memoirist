# Current Claude Code toolkit

Everything set up for working on memoirist with Claude Code, and when to use each one. For the order to use them in, with text to copy, see [WORKFLOW.md §2 "Step by step"](WORKFLOW.md#step-by-step-exactly-what-to-type).

**Keep this file current:** when you add, remove or rename a skill, subagent, hook or prompt, update the matching table here in the same change.

## At a glance: which tool for which moment

| You want to… | Use |
|---|---|
| Check a sprint or feature is ready to start | `/sprint-ready` |
| Settle an open question | `/record-decision` |
| Check two features can be built at the same time | `/parallel-check` |
| Build one sprint task end to end | `/implement-task` |
| Change the database | `/new-migration` |
| Add or change an endpoint | `/new-endpoint` |
| Get an independent review of your changes | `spec-reviewer` subagent |
| Check a screen against the design rules at phone and laptop width | `node docs/design/explorations/tools/audit.mjs <url>` (D-40) |
| Make sure the docs still match the code | `/sync-docs` |
| Bring the docs in line after editing the README | `/sync-readme` |
| Split the roadmap into features | [prompts/split-into-features.md](prompts/split-into-features.md) |
| Look up current library docs | context7 |
| Get quizzed on a change before committing | `/review-with-me` |
| Learn a topic properly, with a small exercise | `/teach` |
| Record what you learned | `/log-learning` |
| Get any answer in plain, short sentences, framed for learning | `/ste` |
| Change how much Claude teaches as it works | Output style (see [LEARNING.md](LEARNING.md)) |

---

## Project skills
Type `/name` to run one. Skills marked **You only** run only when you type them; the others Claude can also start on its own when your request matches.

| Skill | What it does | When to use it | Changes files? | Who starts it |
|---|---|---|---|---|
| `/implement-task [id]` | Reads the task, its README promise and (for screens) its user flow; offers you a piece to write yourself (one for your job, one new pattern, or "not this time"); plans and waits for your OK; builds, tests and updates the docs; has spec-reviewer check it; then ticks it off | Every task in [SPRINT_PLAN.md](SPRINT_PLAN.md) | Yes | You or Claude |
| `/new-migration [description]` | The safe recipe for a database change: next version number, conventions, entities, schema doc, tests | Any time a table or column changes | Yes | You or Claude |
| `/new-endpoint [resource]` | The recipe for an API endpoint: contract → DTOs → service → mapper → controller → tests | Adding or changing anything under `/api/v1` | Yes | You or Claude |
| `/sync-docs` | Compares the code with API_CONTRACT and DATABASE_SCHEMA and fixes drift (asks you when behaviour differs) | After endpoint or schema work, and at the end of each feature | Yes (docs) | You or Claude |
| `/sync-readme [section]` | Compares the README (what users get, and when) with PRD, SPRINT_PLAN, DECISIONS, USER_FLOWS and the specs; asks you about anything that needs a decision, then fixes the drift | After you edit the README, or when a hook says the README is newer than the docs | Yes (docs, after you agree) | You or Claude |
| `/sprint-ready [n]` | Reports README items with no task, open questions and gaps that are due, untestable "Done when" items, missing doc sections, sealed-entry leaks and conflicts for a sprint. Verdict: Ready / Ready with warnings / Blocked | Before starting a sprint or feature | No | **You only** |
| `/record-decision [decision]` | Records a decision in DECISIONS.md (a new entry, or an update to the one it changes), closes the matching question or gap, and updates every doc that assumed otherwise. Asks before changing the README | Whenever you answer a Q-x or change your mind about something | Yes (docs) | You or Claude |
| `/parallel-check [P1-04 P1-06]` | Checks dependencies and file overlaps between features, reserves migration numbers, gives a merge order, and writes a kickoff note for each session | Before building two or more features at the same time | No | **You only** |
| `/review-with-me [scope]` | Tours the change file by file in reviewing order, then asks you 3–5 review questions (edge cases, design choices, spot-the-bug, what's missing) and grades each answer. Ends with a score, one strength and one thing to practise | After a task, before committing | No | **You only** |
| `/teach [topic]` | A 15-minute lesson: the idea, how it works underneath, where it shows up in memoirist, a 5–10 minute exercise, and feedback | When something in the code or specs confuses you | No | **You only** |
| `/log-learning [notes]` | Adds an entry to [LEARNING_LOG.md](LEARNING_LOG.md) from the session (or your notes) and updates the skills tracker (Seen → Tried → Can do) | End of a task, review or lesson; the other learning skills offer it | Yes (the log) | You or Claude |
| `/ste [question \| rewrite text \| 90 question]` | Writes or rewrites an answer in "STE-80": about 80% of ASD-STE100 Simplified Technical English (short active sentences, one word per meaning, steps as commands), with listed exceptions for exact technical terms and trade-off reasoning. Frames it for learning: answer, why, syntax to recall, design view, review view, self-test with answers at the end | Any question or text where you want it short, clear and useful for learning; with no argument it rewrites Claude's last answer | No | You or Claude |
| `ui-ux-pro-max` | Design intelligence: styles, palettes, fonts, UX checks (you installed it yourself) | Design work and UI reviews | Depends on the request | You or Claude |

## Subagents
A subagent starts fresh, without your conversation, so it gives a more independent opinion. Ask for it by name.

| Subagent | What it checks | How to ask | Changes files? |
|---|---|---|---|
| `spec-reviewer` | Your changes against the README, API_CONTRACT, DATABASE_SCHEMA, DECISIONS, USER_FLOWS, the five code rule files (security, api, backend, frontend, design; with a checklist for sealed-entry leaks) and the task's "Done when". Verdict: Pass / Pass with notes / Changes needed | "Use the spec-reviewer subagent to review my uncommitted changes for task 3.5" | No (a hook keeps it read-only) |

## Hooks
Hooks run automatically; you don't start them. They're configured in [.claude/settings.json](../.claude/settings.json).

| Hook | Runs when | What it does |
|---|---|---|
| Migration guard ([protect-migrations.mjs](../.claude/hooks/protect-migrations.mjs)) | Before Claude edits or writes a file | Blocks changes to a Flyway migration that's already committed; tells Claude to add a new one instead |
| Doc-sync reminder ([doc-sync-reminder.mjs](../.claude/hooks/doc-sync-reminder.mjs)) | When Claude is about to finish a turn | Reminds Claude when entities or migrations changed after DATABASE_SCHEMA; controllers, DTOs or mappers changed after API_CONTRACT; the README changed after the product docs (`/sync-readme`); a ticked task left CLAUDE.md's Current focus behind; or API code changed after the frontend types were generated. Each reminder at most once per session |
| Session summary ([session-context.mjs](../.claude/hooks/session-context.mjs)) | When a session starts, resumes, is cleared or is compacted | Tells Claude the next task, any open questions blocking its sprint, how many files are uncommitted, and whether the README is newer than the docs |
| Read-only guard ([readonly-bash.mjs](../.claude/hooks/readonly-bash.mjs)) | Before the spec-reviewer subagent runs a shell command | Allows only read commands (git status, diff, log and show; grep; ls; cat…), so the reviewer can't change anything |

## Rules (load automatically)
Path-scoped instructions in [.claude/rules/](../.claude/rules/). Claude reads each one when it touches matching files.

| Rule file | Loads for | Covers |
|---|---|---|
| `backend.md` | `backend/**` | Structure, Java style, persistence, time, Flyway, testing |
| `api.md` | Backend Java and API_CONTRACT.md | Paths, status codes, errors, pagination, uploads, OpenAPI, private input |
| `security.md` | Backend and frontend source | Ownership (deleted entries count as missing), the dev header, Loot Drop redaction (counts and filters too), content safety, secrets, emails and metrics without content |
| `frontend.md` | `frontend/**` | Structure, data fetching, time, editor, capture, styling, tests |
| `design.md` | `frontend/**`, `docs/design/DESIGN.md` | The one design system (D-40), with the values of the chosen look (D-41, DESIGN.md): tokens, the spacing scale, text sizes, one accent, corners, tap targets, loading targets, the check to run after every fix, and which task fixes which problem from the round 2 audit |
| `docs.md` | `docs/**`, `README.md` | Which doc wins, changing every mention together, IDs, README edits only with approval, house style |
| `claude-config.md` | `.claude/**`, `CLAUDE.md`, `.mcp.json` | Keeping CLAUDE.md short, where instructions belong, writing and testing hooks, keeping this file current |

## What Claude reads in every new session

| What | Where | When it loads |
|---|---|---|
| Project instructions | [CLAUDE.md](../CLAUDE.md) | Every session. Keep it under 200 lines |
| Your private notes (optional) | `CLAUDE.local.md` (gitignored) | Every session, after CLAUDE.md |
| Claude's auto memory | `~/.claude/projects/<project>/memory/` | Every session (the first 200 lines). Claude adds to it from your corrections |
| Session summary | The SessionStart hook above | At start, resume, `/clear` and after compaction |
| Skill and subagent descriptions | `.claude/skills/`, `.claude/agents/` | The descriptions always; the full instructions only when one is used |
| Rules | `.claude/rules/` | Only when Claude touches matching files |

`/context` shows what's loaded and how much room it takes. `/memory` opens CLAUDE.md, `CLAUDE.local.md` and the auto memory.

## Connections (MCP)

| Name | What it gives Claude | Where it's set up |
|---|---|---|
| context7 | Current documentation for libraries (Spring Boot 4, TipTap 3, Tailwind 4, …) | [.mcp.json](../.mcp.json); may ask you to approve or sign in the first time |

## Reusable prompts
Paste these into a new session. They live in [prompts/](prompts/).

| Prompt | What it does | Start in |
|---|---|---|
| [split-into-features.md](prompts/split-into-features.md) | Checks the phases are in a buildable order, proposes features (`Pn-xx`), then writes the feature index and Phase 1 briefs after you approve | Plan mode |
| [overnight-phase-1.md](prompts/overnight-phase-1.md) | Builds Sprints 1–3 unattended as a workflow (one fresh agent per task), one stacked PR per sprint, never stopping: it uses documented defaults and reports assumptions and problems at the end. Checklist in [WORKFLOW.md §5](WORKFLOW.md#5-overnight-runs) | Auto mode, `learn-later` style |
| [overnight-sprint-4.md](prompts/overnight-sprint-4.md) | Builds the rest of Sprint 4 (the React UI). Part A, with you: preflight, `/sprint-ready 4` questions, and one approved `npm install` of the D-13 libraries. Part B, unattended: one workflow run per task, reading the usage limits between tasks, waiting for resets and resuming from cache, then the stacked Sprint 4 PR | Auto mode, `learn-later` style |
| [overnight-ux-polish.md](prompts/overnight-ux-polish.md) | Sprint 4, part 2, unattended from start to finish: reviews the whole Phase 1 app as a senior UX designer, a first-time user and a daily writer on a phone, against Memorist and Day One; records a motion spec (quiet, plus one or two signature moments) in DESIGN.md §7; builds the backlog as tasks 4.19 onwards on `phase-1-sprint-4-part2-ux` (PR #5). Leaves a decision log with pros and cons, before-and-after screenshots, recordings, a private summary page and a GitHub Pages showcase. Needs `npm install` loosened for the night (the prompt says how) | Auto mode, `learn-later` style |
| [overnight-code-review.md](prompts/overnight-code-review.md) | Sprint 4, part 3, unattended, after the UX pass: seven parallel reviewers (invariants, backend, frontend, tests, performance, security, structure), each serious finding checked by three skeptics, then red-first fixes as tasks on `phase-1-sprint-4-part3-review` (PR #6), with a decision log for anything that needs your choice | Auto mode, `learn-later` style |
| [design-round.md](prompts/design-round.md) | Runs one round of design explorations unattended as a workflow: plans 4–5 designs from the newest feedback in `design/explorations/FEEDBACK.md`, builds each in two colour themes, light and dark, at phone and laptop width, holds every design to D-40's limits with `tools/audit.mjs --mockup`, and makes screenshot boards to message friends. Commits nothing | Auto mode, `learn-later` style |

## Output styles
How much Claude teaches as it works. Switch with `/output-style <name>`; the values are explained in [LEARNING.md](LEARNING.md).

| Style | Where it's defined | Use it for |
|---|---|---|
| `Learning` | Built in | Daytime work: Claude leaves `TODO(human)` pieces and waits for you |
| `learn-later` | [.claude/output-styles/learn-later.md](../.claude/output-styles/learn-later.md) | Overnight or busy days: never waits; leaves practice blocks with the answer in a marked block |
| `Explanatory`, `default` | Built in | Reasoning only, or no extra teaching |

## Useful built-in commands
These come with Claude Code.

| Command | Use it for |
|---|---|
| `/clear` | Start fresh between tasks |
| `/context` | See which instruction files are loaded and how much context they use |
| `/memory` | Open CLAUDE.md, `CLAUDE.local.md` and Claude's auto memory |
| `/code-review` | A bug-focused review of your changes |
| `/security-review` | A security review before Phase 2 and Phase 3 |
| `/simplify` | Tidy up changed code (quality only, not bugs) |
| `/fewer-permission-prompts` | After a week of real work, allow the safe commands Claude keeps asking about |
| `/doctor prompt-audit` | Find contradictions across CLAUDE.md, rules and skills |
| `/output-style [name]` | Switch how much Claude teaches: `learning`, `explanatory`, `default`… (values explained in [LEARNING.md](LEARNING.md)) |

---

## Example prompts
One ready-to-copy example for each tool. Swap in your own task, feature or question.

### Skills
| Tool | Example |
|---|---|
| `/implement-task` | `/implement-task 3.5` |
| | `/implement-task` *(no ID: picks the next unticked task)* |
| `/new-migration` | `/new-migration add_location_to_entries — an optional place name on each entry, up to 150 characters` |
| `/new-endpoint` | `/new-endpoint eras CRUD — every row of API_CONTRACT §Eras` |
| `/sync-docs` | `/sync-docs` |
| | `Run /sync-docs for the Tags work only and show me the drift table before changing anything.` |
| `/sprint-ready` | `/sprint-ready 3` |
| `/sync-readme` | `/sync-readme` *(after you edit the README)* |
| `/record-decision` | `/record-decision "Q14: show the Help me think button after an 8-second pause"` |
| | `/record-decision "Use Lucide icons only; no second icon library"` |
| `/parallel-check` | `/parallel-check P1-04 P1-06` |
| `/review-with-me` | `/review-with-me` *(the uncommitted changes)* |
| | `/review-with-me 3.4` |
| `/teach` | `/teach JPA lazy loading and why it fails outside a transaction` |
| | `/teach` *(no topic: suggests three for the next sprint)* |
| `/log-learning` | `/log-learning` *(after a review or lesson)* |
| | `/log-learning finally understood why the service, not the controller, checks ownership` |
| `/ste` | `/ste why does the service, not the controller, check ownership?` |
| | `/ste` *(no argument: rewrites the last answer)* |
| | `/ste 90 explain @Transactional` *(stricter: about 1 rule break in 10 sentences)* |
| `ui-ux-pro-max` | `Use ui-ux-pro-max to propose 3 clearly different design directions for a private journaling PWA: one scrapbook, one editorial, one dark "time capsule". Give a palette, font pairing and card style for each.` |

### Subagent
| Tool | Example |
|---|---|
| `spec-reviewer` | `Use the spec-reviewer subagent to review my uncommitted changes for task 3.5. Show me the findings before fixing anything.` |
| | `Use the spec-reviewer subagent to review everything on this branch since main against feature P1-04's brief.` |
| | `Use the spec-reviewer subagent, focusing only on Loot Drop redaction across the feed, week, timeline and single-entry responses.` |

### Hooks
Hooks run by themselves, so there's nothing to type. To check one is working:
| Hook | Example |
|---|---|
| Migration guard | `Try to add a comment to V1__core_schema.sql and tell me what the hook says.` *(after V1 is committed; it should be blocked)* |
| Doc-sync reminder | Nothing to do: if you change a controller and finish without touching the docs, Claude will be reminded to run `/sync-docs` |
| Session summary | Start a new session and ask `What's next?` |
| Read-only guard | `Ask the spec-reviewer subagent to delete a scratch file and tell me what the hook said.` *(it should be blocked)* |

### Connections
| Tool | Example |
|---|---|
| context7 | `Use context7 to check how TipTap 3 configures the Link extension to allow only http, https and mailto.` |
| | `Use context7 to confirm the Spring Boot 4 way to map a JSONB column with Hibernate 7.` |

### Reusable prompts
| Prompt | Example |
|---|---|
| [split-into-features.md](prompts/split-into-features.md) | In a new session in Plan mode, paste everything below its line |

### Built-in commands
| Command | Example |
|---|---|
| `/clear` | `/clear` *(between tasks)* |
| `/code-review` | `/code-review` |
| `/security-review` | `/security-review` *(before deploying Phase 2)* |
| `/simplify` | `/simplify` *(after a task works, to tidy the changed code)* |
| `/fewer-permission-prompts` | `/fewer-permission-prompts` |
| `/doctor prompt-audit` | `/doctor prompt-audit` |

---

## Planned, not built yet

| Name | Type | What it would do |
|---|---|---|
| `/start-feature [id]` | Skill | Chain the pre-implementation steps: readiness, decisions, library checks, specs, spec review, commit |
| `/close-feature [id]` | Skill | Run the demo, `/sync-docs` and `spec-reviewer`, mark the feature Done, propose the commit |
| `phase-retro.md` | Prompt | End-of-phase review: what to add to CLAUDE.md or the skills; tag `phase-n-done` |
| Auto-format | Hook | Run Spotless (Java) and Prettier (frontend) after each edit, once the code exists |
| `security-reviewer` | Subagent | Ownership, redaction, tokens and secrets review before Phases 2 and 3 |
