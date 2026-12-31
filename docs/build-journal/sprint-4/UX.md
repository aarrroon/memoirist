# Sprint 4, part 2: UX

> **Tasks:** 4.19 to 4.29 ([SPRINT_PLAN](../../SPRINT_PLAN.md#sprint-4-part-2-ux)) · **Branch:** `phase-1-sprint-4-part2-ux`, stacked on `phase-1-sprint-4` · **Built:** 2026-12-02 23:07 to 2026-12-31 (Melbourne time), unattended, with many pauses · **Status:** all eleven tasks are built, reviewed and ticked.
> **Built:** a review of every screen by five reviewers, then the fixes: a motion system, a quicker and safer capture, editing, feedback after every action, photos prepared while you type, rich text templates, and two signature moments. The tasks before it are in [the Sprint 4 overview](README.md).

## The goal
Sprint 4 built every Phase 1 screen, and each one passed the design check. That check reads spacing, colour and contrast. It can't say whether the app is pleasant to *use*: whether you can tell a save worked, or where focus went, or why a photo entry takes 15 seconds. So this part started with people-shaped questions instead of rules. Five reviewers used the app, a sixth agent tried to prove them wrong, and the findings that survived became tasks 4.19 to 4.28. Task 4.29 came from your own feedback during the run.

## What the review found
[REVIEW.md](../../ux-review/REVIEW.md) has all 48 findings with evidence. The reviewers were a UX designer, a first-time user, a daily writer on a phone, a benchmark against Memorist and Day One, and a motion designer. A skeptic challenged every high finding: none was refuted, and six were lowered to medium.

**What already worked:** the design system held on every screen, except for the size of the feed's photos, and a sealed Loot Drop never leaked its words (D-10).

| # | Finding | Fixed in |
|---|---|---|
| 1 | The feed had no link into an entry | 4.22 |
| 2 | A saved entry couldn't be edited, or sealed from its menu | 4.21 |
| 3 | An untitled entry's page said its date twice | 4.21 |
| 4 | A photo entry waited on Save, 11 to 17 s on a slowed-down phone (4x CPU) | 4.24 |
| 5 | Focus fell to the page after capture closed | 4.20, 4.23 |
| 6 | Saving while recording dropped the recording | 4.20 |
| 7 | Deleting an Era looked like a failure | 4.23 |
| 8 | A saved entry landed out of sight, and nothing said it had saved (found by all five) | 4.20, 4.23 |
| 9 | Capture opened with focus on Cancel | 4.20 |
| 10 | Feed photos were over twice the size they are drawn at | 4.22 |

**The pattern:** six of the ten (4 to 9) are about what happens around an action: the wait, where focus goes, whether anything says it worked. The screens were right and the joins between them weren't. Five findings were left alone on purpose (#17, #18, #21, #35, #36), with reasons in [the review](../../ux-review/REVIEW.md#not-taken-inside-phase-1).

## What was built, in the order it landed
| Task | Commit | What changed | Journal entry | Spec review |
|---|---|---|---|---|
| 4.19 | [`c170c9b`](https://github.com/aarrroon/memoirist/commit/c170c9bed2a8175213eb1f85200d91969201b592) | Four durations, three easings and six keyframes as tokens; `lib/motion.ts` and `lib/dialog.ts`; menus, dialogs, the seal panel, notices and the swipe retimed; the budget check in CI | [Motion foundation](4.19-motion-foundation.md) | Changes needed, then pass with notes |
| 4.20 | [`0ebed63`](https://github.com/aarrroon/memoirist/commit/0ebed636499647d11d7aac6cb7235a131915054b) | The caret starts in the text; Save keeps a recording that is still running; a save closes at once, brings the entry into view and says "Saved"; focus returns to where it was | [Capture: a quick line, and nothing lost](4.20-capture-quick-line.md) | Changes needed twice, all fixed |
| 4.21 | [`99a3c05`](https://github.com/aarrroon/memoirist/commit/99a3c059ee273c206821471c294020cef6196f82) | *Edit* on the entry page and in the ⋯ menu; *Seal as Loot Drop* from the ⋯ menu; the date said once; links to the week and its Eras | [Edit an entry, and seal a saved one](4.21-edit-entry.md) | Pass with notes |
| 4.22 | [`608d89f`](https://github.com/aarrroon/memoirist/commit/608d89fbc98c75107c2de3e240e37b295dde553e) | Every entry links to its page; a tapped photo opens at that photo; the first letter waits; *On this day* stays open; hover states; a smaller screen copy (D-43) | [The feed: open an entry, and lighter photos](4.22-feed-open-entry.md) | Pass with notes |
| 4.23 | [`ef70d3e`](https://github.com/aarrroon/memoirist/commit/ef70d3e202fb985251c5353cd50beaef6954f505) | *Undo* after a delete; status lines that take focus; the year in notices; red on every destructive action (D-40) | [Feedback after every action](4.23-feedback-after-actions.md) | Changes needed, then pass with notes |
| 4.26 | [`c86dfeb`](https://github.com/aarrroon/memoirist/commit/c86dfebfb5cc62d1b84a1fa2b02344a6efe9b078) | A picture on each *On this day* row; an Era's photo and voice-note counts; a voice note's length stored (`V4`) | [What the server adds](4.26-backend-counts.md) | Pass with notes |
| 4.24 | [`ff01dc6`](https://github.com/aarrroon/memoirist/commit/ff01dc6c9ccb14160c6aaa1a11e1213b6c6fbea5) | Photos prepared in our own worker as they are picked; two uploads at a time with progress; a quicker photo dump with *Leave out*; a feed that redraws only what changed | [Photos: ready while you type](4.24-photos-prepared-on-pick.md) | Changes needed, then pass with notes |
| 4.29 | [`e32a68d`](https://github.com/aarrroon/memoirist/commit/e32a68d3e27eddd0ebffd5ebea70fc7ddb794412) | Added from your feedback during the run: a template is a TipTap document (`V5`, D-06), written in capture's editor and inserted as written | [Templates written as rich text](4.29-rich-text-templates.md) | Pass with notes, twice |
| 4.25 | [`ceafa4e`](https://github.com/aarrroon/memoirist/commit/ceafa4eec5cb911855e58e3d3fc797e6fabaa864) | One *Can't reach memoirist* block with one *Try again*; *Not here*; outlines that fade into content; the Timeline's layout shift from 0.063 to 0 | [Lists and screens: the small fixes](4.25-lists-small-fixes.md) | Pass with notes |
| 4.27 | [`8009cea`](https://github.com/aarrroon/memoirist/commit/8009ceaf18d83ccc33ad3d8b2d6c1eaf40ecafa5) | A new screen rises in, Back only fades; "← Journal" keeps your place; a back-link row on a laptop; the sealed page centred | [Moving between screens](4.27-moving-between-screens.md) | Pass with notes |
| 4.28 | [`5d80966`](https://github.com/aarrroon/memoirist/commit/5d80966686f1029aff7bc3035634f19cfc59b438) | The first opening of a Loot Drop and the sealing of one, each once, each skipped by a tap; an opening in the feed slides the rest down | [Signature moments](4.28-signature-moments.md) | Changes needed twice, all fixed |

The review, the motion spec (D-44) and the plan are [`8773e09`](https://github.com/aarrroon/memoirist/commit/8773e092d611b0df73e60952200f0ba31caca4eb). 4.26 and 4.29 were built in a worktree and merged in [`b809385`](https://github.com/aarrroon/memoirist/commit/b809385248756dee3d7ab09cf108e0991a3a94a5). Every choice made on the way is in [the decision log](../../ux-review/DECISIONS_LOG.md) (134 of them); the ones that need your eye are in [the overnight report](../../OVERNIGHT_REPORT.md#ux-needs-attention).

**The numbers that moved**

| What | Before | After |
|---|---|---|
| Save a photo entry (4x CPU) | 11 to 17 s | 0.7 to 3.2 s |
| File a six-photo dump (4x CPU) | 43 s | 4.8 to 9.4 s |
| Longest task after Save (4x CPU) | 233 to 378 ms, in 4.24's first build | 177 ms |
| Layout shift on the Timeline | 0.063 | 0 |
| Layout shift when a Loot Drop with a photo opens in the feed | 0.27, in 4.28's first build | 0.00 |
| Frontend unit tests | 536 | 783 |
| Playwright spec files | 2 (F-03, F-06) | 12: eight flows, and `motion`, `hover`, `lists` and `moments` |
| The feed's first JavaScript (limit 200 kB) | 195.25 kB after 4.19 | 199.52 kB |

## The motion system
**The rule (D-44, [DESIGN.md §7](../../design/DESIGN.md)):** motion explains what just happened. It fades or moves a few pixels, lasts 150 to 250 ms, never blocks a tap and never shifts the page. Only two moments run longer.

There are three layers, and each new effect uses the lowest one that can do the job:
1. **CSS on tokens** for anything that starts because an element appeared or its state changed.
2. **The Web Animations API**, through `play()` and `leave()`, when JavaScript has to know the moment or wait for the end. For example, a row must fade *before* the list drops it.
3. **The Motion library** for one screen only, the Loot Drop opening, where three steps overlap on one clock. It weighs 36 kB, so it sits in its own chunk that no other screen loads.

```mermaid
flowchart TD
  subgraph tokens["src/index.css: the tokens"]
    D["Durations<br/>quick 150, base 200,<br/>panel 250, moment 700 ms"]
    E["Easings<br/>out, in, in-out"]
    K["Keyframes and utilities<br/>rise-in, fade-in, menu-in, panel-in,<br/>screen-rise, makes-room, opens-in-place"]
    R["prefers-reduced-motion rule<br/>every CSS animation and transition<br/>cut to 0.01 ms"]
  end

  subgraph js["src/lib: when JavaScript starts it"]
    M["motion.ts, in the feed's first load<br/>MOTION and EASE mirror the tokens<br/>prefersReducedMotion, useReducedMotion<br/>markArriving, useArriving"]
    P["play.ts, loaded later<br/>play: Web Animations on token values<br/>leave: fade, close the gap, then commit"]
    G["dialog.ts<br/>keeps a dialog mounted while it fades"]
    U["useDelayed.ts: useOutline<br/>a fade only if the outline was drawn"]
  end

  D --> K
  E --> K
  D -. "motion.test.ts checks they match" .-> M
  E -. "motion.test.ts checks they match" .-> M
  M --> P

  K --> C1["Menus, popovers, dialogs,<br/>the seal panel, the capture frame"]
  G --> C1
  D --> C2["Vaul sheet, Sonner notices,<br/>the photo swipe's glide"]
  K --> C3["A new screen rises, Back fades<br/>screenEntrance.ts"]
  M --> C3
  K --> C4["A saved, restored or opened entry<br/>FeedEntry, OpenedRow"]
  M --> C4
  U --> C5["Outline to content, nine screens"]
  P --> C6["Delete an entry, erase or restore a row"]
  P --> C7["Sealing: the star draws its trail<br/>sealing.ts"]
  P --> C8["An opening in the feed<br/>slideBelow.ts"]
  M --> C9["The Loot Drop opening<br/>LootDropOpening.tsx, Motion library"]

  R -. "stops them all" .-> K
```

**Reduced motion is answered in each layer, because CSS can't answer for JavaScript.** The media query in `index.css` ends every CSS animation at once, but it doesn't reach `element.animate()`. So `play()` asks `prefersReducedMotion()` itself: it plays nothing, or an opacity fade of 150 ms at most where the caller allows one. `leave()` skips the fade and commits straight away. The Motion chunk asks too, and sets `MotionConfig reducedMotion="user"`. `e2e/motion.spec.ts` and `e2e/moments.spec.ts` check it in a real browser.

**Two details worth remembering**
- **`markArriving(id)` is a note left for a component that doesn't exist yet.** The save knows an entry is new; the feed draws it a refetch later. The save writes the ID down, and the entry reads it once as it mounts. So an entry rises when you save it, not each time you scroll to it.
- **The tokens exist twice, in CSS and in `MOTION`,** because the Web Animations API takes numbers and curves, not `var()`. A unit test reads `index.css` and fails if the two differ.

## Before and after
All of it is sample content. The befores were taken on 2026-12-02, except Write's, which is Sprint 4's own picture from task 4.15: the run's `ux-before/write-*` shots were taken before the sheet had finished opening.

| Screen | Before | After | Before, dark | After, dark |
|---|---|---|---|---|
| **Journal** (4.22, 4.26)<br>*On this day* shows its picture, an entry opens from its title or photo, and the first letter is still there | <img src="screens/ux-before/feed-375-light.png" width="130" alt="Journal before, light mode"> | <img src="screens/4.26-feed-after-light.png" width="130" alt="Journal after, light mode"> | <img src="screens/ux-before/feed-375-dark.png" width="130" alt="Journal before, dark mode"> | <img src="screens/4.26-feed-after-dark.png" width="130" alt="Journal after, dark mode"> |
| **Write** (4.20)<br>The caret starts in the text, and the tray says "Add photos" | <img src="screens/4.15-capture-light.png" width="130" alt="Write before, light mode"> | <img src="screens/4.20-write-after-light.png" width="130" alt="Write after, light mode"> | <img src="screens/4.15-capture-dark.png" width="130" alt="Write before, dark mode"> | <img src="screens/4.20-write-after-dark.png" width="130" alt="Write after, dark mode"> |
| **Entry** (4.21, 4.23, 4.27)<br>The date is said once; *Edit*, the week and Era links are new; *Delete entry* is last, in red | <img src="screens/ux-before/entry-375-light.png" width="130" alt="Entry before, light mode"> | <img src="screens/4.27-entry-after-light.png" width="130" alt="Entry after, light mode"> | <img src="screens/ux-before/entry-375-dark.png" width="130" alt="Entry before, dark mode"> | <img src="screens/4.27-entry-after-dark.png" width="130" alt="Entry after, dark mode"> |
| **Photo dump** (4.24)<br>The picker opens in the menu's own tap, so the first thing you see is the plan | <img src="screens/ux-before/photo-dump-375-light.png" width="130" alt="Photo dump before, light mode"> | <img src="screens/4.24-photo-dump-after-light.png" width="130" alt="Photo dump after, light mode"> | <img src="screens/ux-before/photo-dump-375-dark.png" width="130" alt="Photo dump before, dark mode"> | <img src="screens/4.24-photo-dump-after-dark.png" width="130" alt="Photo dump after, dark mode"> |
| **First letter** (4.22)<br>The card used to vanish with the first-run screen; now it waits below the first entry | <img src="screens/ux-before/first-run-375-light.png" width="130" alt="First letter before, light mode"> | <img src="screens/4.22-letter-after-light.png" width="130" alt="First letter after, light mode"> | <img src="screens/ux-before/first-run-375-dark.png" width="130" alt="First letter before, dark mode"> | <img src="screens/4.22-letter-after-dark.png" width="130" alt="First letter after, dark mode"> |
| **Week** (4.25, 4.27)<br>*Edit week* sits in the top bar; the Era link is a 44 px target | <img src="screens/ux-before/week-375-light.png" width="130" alt="Week before, light mode"> | <img src="screens/4.27-week-after-light.png" width="130" alt="Week after, light mode"> | <img src="screens/ux-before/week-375-dark.png" width="130" alt="Week before, dark mode"> | <img src="screens/4.27-week-after-dark.png" width="130" alt="Week after, dark mode"> |
| **Era** (4.26, 4.27)<br>The band counts photos and voice notes; *Edit* sits in the top bar | <img src="screens/ux-before/era-375-light.png" width="130" alt="Era before, light mode"> | <img src="screens/4.27-era-after-light.png" width="130" alt="Era after, light mode"> | <img src="screens/ux-before/era-375-dark.png" width="130" alt="Era before, dark mode"> | <img src="screens/4.27-era-after-dark.png" width="130" alt="Era after, dark mode"> |
| **Eras** (4.25)<br>The dates and the length each stay whole when the line wraps | <img src="screens/ux-before/eras-375-light.png" width="130" alt="Eras before, light mode"> | <img src="screens/4.25-eras-after-light.png" width="130" alt="Eras after, light mode"> | <img src="screens/ux-before/eras-375-dark.png" width="130" alt="Eras before, dark mode"> | <img src="screens/4.25-eras-after-dark.png" width="130" alt="Eras after, dark mode"> |
| **Timeline** (4.25)<br>The chips end on the gutter; *Recently deleted* comes last, after the last page | <img src="screens/ux-before/timeline-375-light.png" width="130" alt="Timeline before, light mode"> | <img src="screens/4.25-timeline-after-light.png" width="130" alt="Timeline after, light mode"> | <img src="screens/ux-before/timeline-375-dark.png" width="130" alt="Timeline before, dark mode"> | <img src="screens/4.25-timeline-after-dark.png" width="130" alt="Timeline after, dark mode"> |
| **Templates** (4.29)<br>The list looks the same; opening a template shows capture's editor, not a list of prompts | <img src="screens/ux-before/templates-375-light.png" width="130" alt="Templates before, light mode"> | <img src="screens/4.29-template-open-after-light.png" width="130" alt="Templates after, light mode"> | <img src="screens/ux-before/templates-375-dark.png" width="130" alt="Templates before, dark mode"> | <img src="screens/4.29-template-open-after-dark.png" width="130" alt="Templates after, dark mode"> |
| **Recently deleted** (4.23)<br>*Erase now* is red, and Restore says where the entry went | <img src="screens/ux-before/recently-deleted-375-light.png" width="130" alt="Recently deleted before, light mode"> | <img src="screens/4.23-recently-deleted-after-light.png" width="130" alt="Recently deleted after, light mode"> | <img src="screens/ux-before/recently-deleted-375-dark.png" width="130" alt="Recently deleted before, dark mode"> | <img src="screens/4.23-recently-deleted-after-dark.png" width="130" alt="Recently deleted after, dark mode"> |
| **Tags** (4.19)<br>The list is the same; the after picture catches the dialog as it fades out | <img src="screens/ux-before/tags-375-light.png" width="130" alt="Tags before, light mode"> | <img src="screens/4.19-dialog-closing-after-light.png" width="130" alt="Tags after, light mode"> | <img src="screens/ux-before/tags-375-dark.png" width="130" alt="Tags before, dark mode"> | <img src="screens/4.19-dialog-closing-after-dark.png" width="130" alt="Tags after, dark mode"> |
| **You** (4.25)<br>32 px between sections, less inside them | <img src="screens/ux-before/you-375-light.png" width="130" alt="You before, light mode"> | <img src="screens/4.25-you-after-light.png" width="130" alt="You after, light mode"> | <img src="screens/ux-before/you-375-dark.png" width="130" alt="You before, dark mode"> | <img src="screens/4.25-you-after-dark.png" width="130" alt="You after, dark mode"> |
| **Sealed Loot Drop** (4.23, 4.28)<br>*Delete* is red; *Extend the seal* now asks with both dates | <img src="screens/ux-before/lootdrop-sealed-375-light.png" width="130" alt="Sealed Loot Drop before, light mode"> | <img src="screens/4.28-sealed-loot-drop-after-light.png" width="130" alt="Sealed Loot Drop after, light mode"> | <img src="screens/ux-before/lootdrop-sealed-375-dark.png" width="130" alt="Sealed Loot Drop before, dark mode"> | <img src="screens/4.28-sealed-loot-drop-after-dark.png" width="130" alt="Sealed Loot Drop after, dark mode"> |
| **Opened Loot Drop** (4.21, 4.28)<br>*Edit* and the week link are new; its first opening is a moment (the recording below) | <img src="screens/ux-before/lootdrop-opened-375-light.png" width="130" alt="Opened Loot Drop before, light mode"> | <img src="screens/4.28-opened-loot-drop-after-light.png" width="130" alt="Opened Loot Drop after, light mode"> | <img src="screens/ux-before/lootdrop-opened-375-dark.png" width="130" alt="Opened Loot Drop before, dark mode"> | <img src="screens/4.28-opened-loot-drop-after-dark.png" width="130" alt="Opened Loot Drop after, dark mode"> |

**No usable before for *Can't reach memoirist*:** the run's picture caught the loading outline. The review's own evidence shows [the old block](../../ux-review/evidence/ux-designer/UX-15-inner-cant-reach-block.png), and this is the one every screen now uses:

<img src="screens/4.25-cant-connect-after-light.png" width="160" alt="Can't reach memoirist, light mode"> <img src="screens/4.25-cant-connect-after-dark.png" width="160" alt="Can't reach memoirist, dark mode"> <img src="screens/4.25-cant-connect-week-after-light.png" width="160" alt="Can't reach memoirist on a week, light mode">

**On a laptop (1440 px)**

| Screen | Before | After |
|---|---|---|
| **Entry** (4.27)<br>A back-link row, with *Edit* on it | <img src="screens/ux-before/entry-1440-light.png" width="300" alt="Entry on a laptop before, light mode"> | <img src="screens/4.27-entry-1440-after-light.png" width="300" alt="Entry on a laptop after, light mode"> |
| Entry, dark | <img src="screens/ux-before/entry-1440-dark.png" width="300" alt="Entry on a laptop before, dark mode"> | <img src="screens/4.27-entry-1440-after-dark.png" width="300" alt="Entry on a laptop after, dark mode"> |
| **Week** (4.27)<br>The same row, with *Edit week* | <img src="screens/ux-before/week-1440-light.png" width="300" alt="Week on a laptop before, light mode"> | <img src="screens/4.27-week-1440-after-light.png" width="300" alt="Week on a laptop after, light mode"> |
| Week, dark | <img src="screens/ux-before/week-1440-dark.png" width="300" alt="Week on a laptop before, dark mode"> | <img src="screens/4.27-week-1440-after-dark.png" width="300" alt="Week on a laptop after, dark mode"> |
| **Era** (4.27)<br>The same row, with *Edit* | <img src="screens/ux-before/era-1440-light.png" width="300" alt="Era on a laptop before, light mode"> | <img src="screens/4.27-era-1440-after-light.png" width="300" alt="Era on a laptop after, light mode"> |
| Era, dark | <img src="screens/ux-before/era-1440-dark.png" width="300" alt="Era on a laptop before, dark mode"> | <img src="screens/4.27-era-1440-after-dark.png" width="300" alt="Era on a laptop after, dark mode"> |
| **Sealed Loot Drop** (4.27)<br>One 640 px block in the centre | <img src="screens/ux-before/lootdrop-sealed-1440-light.png" width="300" alt="Sealed Loot Drop on a laptop before, light mode"> | <img src="screens/4.27-lootdrop-sealed-1440-after-light.png" width="300" alt="Sealed Loot Drop on a laptop after, light mode"> |
| Sealed Loot Drop, dark | <img src="screens/ux-before/lootdrop-sealed-1440-dark.png" width="300" alt="Sealed Loot Drop on a laptop before, dark mode"> | <img src="screens/4.27-lootdrop-sealed-1440-after-dark.png" width="300" alt="Sealed Loot Drop on a laptop after, dark mode"> |

## Recordings
Short clips at phone size, in light mode. On GitHub, each link opens the file's page, where you can download it. They play on [the showcase page](../../../showcase/index.html).

| Clip | What it shows |
|---|---|
| [4.28-opening](../../../showcase/media/4.28-opening.webm) | The first opening: the light reaches *You* and the words fade up |
| [4.28-feed-opening](../../../showcase/media/4.28-feed-opening.webm) | A Loot Drop opens while the feed shows it, and the rest slides down |
| [4.28-sealing](../../../showcase/media/4.28-sealing.webm) | Sealing from capture: the star draws its trail on the sealed card |
| [4.28-sealing-from-menu](../../../showcase/media/4.28-sealing-from-menu.webm) | The same moment from an entry's ⋯ menu |
| [4.20-cold-open](../../../showcase/media/4.20-cold-open.webm) | Capture on a slow connection: an empty frame first, then the caret in the text |
| [4.20-save](../../../showcase/media/4.20-save.webm) | The sheet leaves and the saved entry rises into view |
| [4.20-capture-close](../../../showcase/media/4.20-capture-close.webm) | Discard: the sheet slides away and focus goes back to Write |
| [4.20-seal](../../../showcase/media/4.20-seal.webm) | A sealed card arrives and takes focus (before 4.28 added its moment) |
| [4.21-edit-save](../../../showcase/media/4.21-edit-save.webm) | Edit a saved entry |
| [4.21-seal-from-menu](../../../showcase/media/4.21-seal-from-menu.webm) | Seal a saved entry (before 4.28) |
| [4.29-template-inserted](../../../showcase/media/4.29-template-inserted.webm) | A template goes in above the line already written |
| [4.24-dump-filing](../../../showcase/media/4.24-dump-filing.webm) | A photo dump files its entries and counts them |
| [4.27-feed-entry-back](../../../showcase/media/4.27-feed-entry-back.webm) | Open an entry, then Back: the feed is where it was |
| [4.22-on-this-day](../../../showcase/media/4.22-on-this-day.webm) | *On this day* opens in place |
| [4.25-outline-to-feed](../../../showcase/media/4.25-outline-to-feed.webm) | The outline fades into the feed |
| [4.23-delete-undo](../../../showcase/media/4.23-delete-undo.webm) | Delete, then Undo |
| [4.23-restore](../../../showcase/media/4.23-restore.webm) | Restore from Recently deleted |
| [4.19-write-menu](../../../showcase/media/4.19-write-menu.webm) | The Write menu arrives from its button |
| [4.19-capture-sheet](../../../showcase/media/4.19-capture-sheet.webm) | The capture sheet slides up in 250 ms |
| [4.19-dialog](../../../showcase/media/4.19-dialog.webm) | A question rises 8 px and fades in |
| [4.19-dialog-close](../../../showcase/media/4.19-dialog-close.webm) | A dialog fades out where it used to vanish |
| [4.19-seal-panel](../../../showcase/media/4.19-seal-panel.webm) | The seal panel slides up and back |
| [4.19-toast](../../../showcase/media/4.19-toast.webm) | A notice rises above the tab bar |
| [4.19-swipe-glide](../../../showcase/media/4.19-swipe-glide.webm) | The arrow keys glide to the next photo |
| [4.19-tray-reorder](../../../showcase/media/4.19-tray-reorder.webm) | Photos slide aside while one is dragged |

## The showcase page
`showcase/index.html` is one static page with the main screens, these pairs and the recordings, made for GitHub Pages. It asks no other host for anything. The screenshots stay here, once: `showcase/screens.txt` names the ones it uses, and [`pages.yml`](../../../.github/workflows/pages.yml) copies them in when it builds the site.

**Nothing is published until you do it.** The site at `aarrroon.github.io/memoirist` serves the design explorations today, from the `gh-pages` branch, and this page would replace them. To publish it:
1. Merge the branch until `pages.yml` is on `main`. GitHub offers a manual run only for workflows on the default branch.
2. In the repository, open Settings, then Pages, and set Source to *GitHub Actions*.
3. Open Actions, choose *Showcase page*, and select *Run workflow* on `main`.

To go back, set Source to *Deploy from a branch* and choose `gh-pages`.

## Lessons
### What went wrong
- **Four builds at once was slower than one.** From 8 to 10 December up to four tasks built side by side in worktrees, each with its own ports and, for migrations, its own database. The code didn't collide much. The laptop did: about 1 GB of memory free, the CPU at 100%, a Gradle build at 19 minutes, and browser tests timing out for no reason in the code. After about 13 hours, none of the four had committed. You chose two at a time, then one, and the last tasks landed in order.
- **Parallel work has a merge bill.** Two branches changed `saveEntry.ts`, `API_CONTRACT.md` and the same row of D-43. A test that found an upload by its place in the list broke, because the other branch had started to upload two at a time. Split work by the files it touches, not by the feature.
- **A usage message was misread.** "Leave 90%" meant *pause when 90% is used*; the builders read it as *stop at 10%*. After that, only the main session watched usage, and the builders were told to ignore it. One owner for one rule.
- **Pauses cost more than their length.** The run stopped at the 5-hour limit many times and at the weekly limit from 5 to 8 December, and the laptop slept from 13 to 22 December. The temporary folder was cleaned in that time, with scripts and merge notes in it. Work survived where it had been committed or written in the journal. Later notes went to a folder that isn't cleaned.
- **Two "befores" were taken too early** (Write and *Can't reach memoirist*), and nobody looked at them until the end. Look at evidence on the day you collect it, because you can't go back for a before.

### What recurred
- **Tests that passed for the wrong reason.** A query that found nothing, so its check always held (4.19); a check that looked before the page had redrawn (4.20); an assertion another rule already kept true (4.21); a role query that skips hidden slides (4.22). Most were found by removing the rule and still seeing green.
- **jsdom hides what a browser shows.** It has no layout, no real animations and no scroll anchoring. The exit fades, TipTap's extra last line (4.29) and the 0.27 layout shift (4.28) all needed a real page.
- **The two most useful reviews said "changes needed".** They caught the long tasks after Save (4.24) and the feed jumping as a Loot Drop opened (4.28). Both builds had passed their own tests.
- **Measuring changed the plan.** The feed's first load was 197 kB, not the 170 kB first counted, because the browser also fetches preloaded chunks. That is why Motion lives in a chunk of its own.

### What to look at first in review
1. `frontend/src/lib/motion.ts` and `play.ts`: small, and every moment depends on them.
2. `frontend/src/features/capture/saveEntry.ts`: three tasks changed it (4.20, 4.21, 4.24), and it is where an entry could be lost.
3. `V5__template_content.sql`: it rewrites rows and drops a column, so it can't be undone without a restore.
4. `frontend/src/features/feed/slideBelow.ts`: the cleverest code of the run, and the first to simplify if you would rather let the feed jump.

## Open items
- **The feed's first JavaScript has 0.48 kB left** of 200 kB. Sprint 5 must make room before it adds to the feed or the shell.
- **Only Chromium was tested.** iPhone Safari is the one that matters most: whether the keyboard rises on the first tap, and whether the photo picker opens from the Write menu.
- **The run's branches stack:** this one goes into `phase-1-sprint-4`, which waits on #4.
- The rest is in [the overnight report](../../OVERNIGHT_REPORT.md#ux-needs-attention).
