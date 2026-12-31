# UX review: Phase 1 (2026-12-02)

The overnight UX run ([prompt](../prompts/overnight-ux-polish.md)) reviewed the whole Phase 1 app on 2026-12-02. Five reviewers walked it for real in Playwright, on a 375 px touch phone and a 1440 px laptop, in light and dark. A second agent (the skeptic) then tried to refute each high-severity finding.

| Reviewer | Short name | Looked at | Findings |
|---|---|---|---|
| Senior UX designer | UX | Every screen and flow, against DESIGN.md and design.md; `audit.mjs` on 15 screens | 21 |
| First-time user | FT | F-01, F-02, F-03, F-06 and F-19, narrated as a newcomer | 16 |
| Daily writer on a phone | DW | Taps and seconds for a quick line, a photo entry, a photo dump and the next morning | 12 |
| Benchmarks | BM | Memorist: Pocket Journal first, then Day One, from their public pages | 14 |
| Motion | MO | What moves today, what motion would cost, a draft spec | 14 |

- **What was decided from it** is in [DECISIONS_LOG.md](DECISIONS_LOG.md) ("decision 17" below means its block 17). The motion spec is [DESIGN.md §7](../design/DESIGN.md#7-states-and-motion) and [D-44](../DECISIONS.md#d-44-motion-quiet-with-two-signature-moments). The fixes are tasks 4.19 to 4.28 in [SPRINT_PLAN.md](../SPRINT_PLAN.md#sprint-4-part-2-ux).
- **Evidence** screenshots are in [evidence/](evidence/), one folder per reviewer. The reviewers shared the dev journal, and each erased what it made.
- **Ranking:** severity first, then reach, then how many reviewers met it, then size (smaller first). A finding seen by several reviewers is one item, and names them all. When their severities differ, the item takes the highest the skeptic left standing (decision 35).
- **Reach** is how many people a finding touches. *Everyone*: every user meets it in normal use. *Most*: a common kind of entry or action. *Some*: one feature, keyboard and screen-reader users, or laptop users. *Few*: a rare action.
- **Severity** is the reviewer's, as the skeptic left it. Nothing was refuted. Six findings were lowered from high to medium (see [Refuted findings](#refuted-findings-and-severities-the-skeptic-changed)).

## Summary

The design system holds. `audit.mjs` passed spacing, type, fonts, corners, boxes, accent, contrast, 44 px targets, the tab bar, overflow and layout shift on every screen in both modes; only the feed's image sizes failed (#10). Dark mode is its own design. 14 of 15 dialogs and menus trap and return focus. A sealed Loot Drop never leaked: an Era holding only a sealed entry counted 0 entries. Reduced motion stops every animation.

The gaps are in the core loop of writing and reading:
- You can't open an entry from the feed, except through the ⋯ menu (#1).
- You can't edit an entry, or seal one you already saved (#2). The photo dump even promises "Add words to them later".
- An untitled entry's page says its date twice (#3).
- On a mid-range phone, a photo entry sits on "Saving…" for 11 to 17 s, because the photos are prepared after Save, on the main thread (#4).
- After capture closes, keyboard focus falls to the page, every time (#5). Four reviewers met it.
- Saving while the recorder runs drops the recording without a word (#6). It is the one place the app loses what the user made.
- Deleting an Era looks like a failure (#7).
- After Save the new entry often lands out of sight, and nothing says it saved (#8). All five reviewers met it.

Motion today comes almost all from libraries, and most of it is over budget (Vaul 500 ms, Sonner 400 ms, Embla's arrows about 810 ms). The menu and panel motion that DESIGN.md asked for was never built. Motion (the library) can't fit: the feed has 3.2 KB of its 200 KB budget left, and Motion's smallest set is 15.5 KB. A document view transition makes the page ignore taps while it runs. So the spec uses CSS tokens for every quiet moment and the Web Animations API for two signature moments: a Loot Drop opening, and sealing.

## Top ten

| # | Finding | Severity | Reach | Seen by | Task |
|---|---|---|---|---|---|
| 1 | The feed has no link into an entry | high | everyone | UX, FT, BM | 4.22 |
| 2 | A saved entry can't be edited, or sealed from its menu | high | everyone | UX, FT, DW | 4.21 |
| 3 | An untitled entry's page says its date twice | high | most | FT, UX | 4.21 |
| 4 | A photo entry waits on Save while its photos are prepared | high | most | DW, BM | 4.24 |
| 5 | Focus falls to the page after capture closes | high | some (keyboard and screen reader), on every save | UX, FT, DW, BM | 4.20, 4.23 |
| 6 | Saving while recording drops the recording | high | some | FT | 4.20 |
| 7 | Deleting an Era looks like a failure | high | few | UX | 4.23 |
| 8 | After Save the entry lands out of sight, and nothing says it saved | medium | everyone | UX, FT, DW, BM, MO | 4.20, 4.23 |
| 9 | Capture opens with focus on Cancel, not in the text | medium | everyone | DW, FT, BM, MO | 4.20 |
| 10 | Feed photos are over twice the size they are drawn at | medium | everyone | UX (DW and BM saw it too) | 4.22 |

## All findings, ranked

### High

#### 1. The feed has no link into an entry
- **Seen by:** UX-04 (high), FT-13 (medium), BM-06 (medium). Reach: everyone. Size S.
- **Screen:** Journal feed (`/`), F-08.
- **Evidence:** the title is a plain `h3` (`FeedEntry.tsx:98`), and the photos, caption and voice note open nothing. The only way in is ⋯ → Open, so a caption cut at three lines can't be read in full. The sealed card next to it is one link, so the two kinds of card behave differently. [UX-04](evidence/ux-designer/UX-04-feed-open-only-in-menu.png), [FT-13](evidence/first-time-user/FT-13-more-actions-only-open-delete.png).
- **Fix:** make the title a link to `/entries/:id`, as DESIGN.md §4 says ("the title (`title`, a link)"). For an untitled entry, its display-title line is the link. A tap on a photo that isn't a swipe opens the entry at that photo (Embla's `clickAllowed()`).
- **Task:** 4.22.

#### 2. A saved entry can't be edited, or sealed from its menu
- **Seen by:** UX-03, FT-03, DW-07 (all high). Reach: everyone. Size L.
- **Screen:** entry view (`/entries/:id`) and the feed's more-actions menu; F-09 and F-06.
- **Evidence:** the entry view offers only Delete, and the menu only Open and Delete. `EntryMenu.tsx` and `EntryPage.tsx` say Edit comes "when a task builds the edit view", and no task did. A typo or a wrong tag can't be fixed. The next morning, adding a line to yesterday takes 7 steps through a new backdated entry. The photo dump says "Add words to them later" (`PhotoDump.tsx:278`), which nothing allows. F-06 starts from the more-actions menu, which has no Seal. [UX-03](evidence/ux-designer/UX-03-entry-date-twice-no-edit.png), [FT-03](evidence/first-time-user/FT-03-no-way-to-add-words.png), [DW-07](evidence/daily-writer/DW-07-no-edit-next-morning.png).
- **Fix:** build F-09. *Edit* is the entry view's one quiet action, top right (DESIGN.md §6), and an item above Delete in the menu. It opens capture with the entry's title, text, date, template, tags, soundtrack and media, and saves with `PUT /entries/{id}` and the media calls. Add *Seal as Loot Drop* to the menu (F-06). A sealed entry keeps only *Extend the seal* and *Delete* (F-07). No backend change: the endpoints exist (decision 21).
- **Task:** 4.21.

#### 3. An untitled entry's page says its date twice
- **Seen by:** FT-04 (high, kept by its skeptic), UX-05 (lowered to medium by its skeptic). Reach: most (every entry without a title). Size S.
- **Screen:** entry view, F-08 and F-19.
- **Evidence:** "Saturday 28 November 2026" is both the day line and the heading (`EntryPage.tsx:107` and `:127`). CLAUDE.md's design rules forbid a fact repeated on one screen. `audit.mjs` can't see it. Nothing on the page leads back to its week or Era, though DESIGN.md §6 puts a foot line there. [FT-04](evidence/first-time-user/FT-03-no-way-to-add-words.png), [UX-05](evidence/ux-designer/UX-03-entry-date-twice-no-edit.png).
- **Fix:** show the date once, as the heading, with no day line above it (decision 16). Add DESIGN.md §6's foot line: "In New job. Written from the Trip day template.", each name a link. The week and its Eras come from `weeklyLogId` and `GET /weeks/{id}`, so no backend change.
- **Task:** 4.21.

#### 4. A photo entry waits on Save while its photos are prepared
- **Seen by:** DW-05 (high), DW-09 (medium), BM-08 (low). Reach: most. Size M.
- **Screen:** capture with photos (F-03) and the photo dump (F-19).
- **Evidence:** with Chrome's 4x CPU slow-down, one 12 MP photo kept the sheet on "Saving…" for 11.1, 11.6 and 17.3 s. The upload itself took 0.58 s. The rest was shrinking the photo and making its two copies on the main thread, after Save, in blocks of up to 2.1 s (`lib/files.ts`, `useWebWorker: false`). The skeptic measured 10.7 s per photo at 4x. A six-photo dump took 43.0 s to file, with "Filing 0 of 6 photos…" for about 9 s. While saving, the screen shows only "Saving…" and "Uploading", though F-03 asks for progress per item. [DW-05](evidence/daily-writer/DW-05-photo-save-waits.png), [DW-09](evidence/daily-writer/DW-09-dump-filing-wait.png), [BM-08](evidence/benchmarks/BM-08-photo-save-no-count.png).
- **Fix:** prepare each photo when it is picked, while the user types, in the library's own worker loaded from the app's own origin (design.md §6, decision 18). Save then only uploads. File a dump two uploads at a time. Count photos as they are prepared and saved.
- **Task:** 4.24.

#### 5. Focus falls to the page after capture closes
- **Seen by:** UX-01, FT-02, DW-10, BM-02 (all high, all reproduced). Reach: some (keyboard and screen-reader users), on every save. Size S.
- **Screen:** capture on a phone and a laptop; also the starter gallery (`/templates`), New Era (`/eras`), delete from the entry view, and *Try again*.
- **Evidence:** after Save, Cancel, Escape, *Seal it* and the first letter's Escape, `document.activeElement` was `body` at both widths, and the next Tab starts again at *Skip to content*. *Keep editing* also drops focus while the sheet stays open. `WriteMenu.tsx:53` stops Radix returning focus to Write, and `CaptureHost` unmounts the sheet, so nothing puts it back. The other 14 dialogs and menus do return it. [BM-02](evidence/skeptic-bm02/BM-02-after-save.png).
- **Fix:** return focus to the control that opened capture (Write, *Write your first entry*, *Write the letter*, *Reply to past you*) after Cancel, Discard or Escape; to the editor after *Keep editing*; to the saved entry after Save (#8). When an action removes its button or changes screen, focus its status line or `#main`, the app's existing pattern (decision 15).
- **Task:** 4.20 (capture), 4.23 (the rest).

#### 6. Saving while recording drops the recording
- **Seen by:** FT-01 (high). Reach: some (voice notes). Size S.
- **Screen:** capture, F-03.
- **Evidence:** Save stays enabled while the recorder runs. After a 3 s recording, Save closed the sheet and the server copy had `media: []`. `canSave` never looks at `recording` (`CaptureForm.tsx:262`), and closing the sheet ends the recorder without keeping it. Cancel asks first; Save doesn't. [FT-01](evidence/first-time-user/FT-01-save-while-recording.png).
- **Fix:** Save and *Seal it* first stop the recording, add it to the tray, then save (decision 23).
- **Task:** 4.20.

#### 7. Deleting an Era looks like a failure
- **Seen by:** UX-02 (high). Reach: few. Size S.
- **Screen:** Era page (`/eras/:id`), F-10.
- **Evidence:** after *Delete Era* the page stays on `/eras/<id>`, titled "Era", saying "This isn't here any more." with *Try again*, and focus on `body`. `useDeleteEra` waits for its refetch, which unmounts the dialog before `navigate('/eras')` can run. [UX-02](evidence/ux-designer/UX-02-era-deleted-try-again.png).
- **Fix:** navigate from the hook itself, or remove the Era's query instead of refetching it. Confirm on the Eras list: "Deleted Tasmania. Its weeks and entries are still in your journal."
- **Task:** 4.23.

### Medium

#### 8. After Save the entry lands out of sight, and nothing says it saved
- **Seen by:** FT-06, DW-04 (lowered from high), BM-01 (lowered from high), UX-08, MO-04. Reach: everyone. Size M.
- **Screen:** Journal feed after Save; the entry view after Delete; the Loot Drop page after *Extend the seal*; the week and Era pages after an edit. F-02, F-07, F-09, F-10, F-15.
- **Evidence:** a week reads oldest first (API_CONTRACT, D-25), so today's entry goes to the foot of the current week. On a busy week it landed 1,776 to 2,936 px down, with scrollY still 0. Saving while scrolled left it above the screen. No toast (only backdated saves toast, `CaptureForm.tsx:556`), no live message, focus on `body`. Deleting from the entry view returns to the Journal with no notice and no Undo. Extending a seal, closing or reopening a week and saving an Era are silent for screen readers. [FT-06](evidence/first-time-user/FT-06-saved-entry-below-fold.png), [DW-04](evidence/daily-writer/DW-04-saved-line-off-screen.png), [BM-01](evidence/benchmarks/BM-01-new-entry-below-fold.png), [BM-01 while scrolled](evidence/benchmarks/BM-01-saved-while-scrolled-no-feedback.png), [BM-01 after a seal](evidence/benchmarks/BM-01-sealed-toast-card-out-of-view.png), [UX-08](evidence/ux-designer/UX-08-saved-entry-off-screen.png), [MO-04](evidence/motion/MO-04-save-no-feedback.png).
- **Fix:** keep the week's order. After Save, jump the entry into view under the sticky Era and week line (no smooth scroll), move focus to it, let it rise in once, and announce "Saved" politely. No toast for a save in this week: the entry in view and the announcement confirm it (D-23 G-04 stays, decision 12). A delete leaves with a short fade and offers *Undo* (decision 20). Changes made in place confirm in a status line, as Tags does. USER_FLOWS F-02 step 4 ("at the top") now says this (decision 13).
- **Task:** 4.20 (save), 4.23 (delete, restore and status lines).

#### 9. Capture opens with focus on Cancel, not in the text
- **Seen by:** DW-01 (lowered from high), FT-10, BM-03, MO-03. Reach: everyone. Size S.
- **Screen:** capture (New entry), F-02.
- **Evidence:** focus starts on Cancel, so no caret shows and a phone's keyboard can't rise. A quick line takes 4 taps (Write, New entry, a tap into the text, Save) and, on a laptop, 5 Tabs to reach the text. The first open showed nothing for 1.2 to 1.7 s on the dev server while the 209.58 KB capture chunk loaded. Memorist's release notes say "Tap + and start typing." [DW-01](evidence/daily-writer/DW-01-focus-on-cancel.png), [FT-10](evidence/first-time-user/FT-10-capture-first-screen.png), [BM-03](evidence/benchmarks/BM-03-capture-opens-without-caret.png).
- **Fix:** New entry, a reply and the letter open with the caret at the end of the text; Photo dump and Diary page keep focus on their first control. Load the capture code when the Write menu opens, and show the sheet's frame while it loads. The iOS keyboard relay is optional (decision 33).
- **Task:** 4.20.

#### 10. Feed photos are over twice the size they are drawn at
- **Seen by:** UX-14 (DW and BM met the same audit failure and left it to UX). Reach: everyone. Size S.
- **Screen:** Journal feed (`/`), F-08.
- **Evidence:** `audit.mjs` fails the images line on `/` at both widths: worst 2.1x at 375 px and 3.2x at 1440 px. The 1600 px screen copy is drawn 750 device pixels wide on a phone (375 px at 2x) and 504 px on a laptop at 1x (a 696 px column, less two 32 px gutters, the 96 px date margin and its 32 px gap). The sample photos pass; any real landscape photo fails.
- **Fix:** make the screen copy fit inside 1000 × 1250 px. 1000 px is the widest that stays within 2x of the laptop's 504 px, and 1250 px is the 4:5 frame at that width. Update D-43 (decision 17).
- **Task:** 4.22.

#### 11. Menus, dialogs and panels don't move; library motion runs long
- **Seen by:** MO-01, MO-02, DW-11 (low), MO-05 (low). Reach: everyone. Size M.
- **Screen:** the Write and More actions menus, popovers, dialogs, alert dialogs, the seal panel, the capture sheet, toasts.
- **Evidence:** every Radix menu, popover and dialog appears and vanishes in one frame, though DESIGN.md §7 asked for 200 ms. Vaul slides the sheet up in 500 ms and its scrim fades for 500 ms; closing is a cut, because the sheet unmounts. Sonner moves toasts for 400 ms. [MO-02](evidence/motion/MO-02-sheet-slide-500ms.png).
- **Fix:** the tokens and keyframes of DESIGN.md §7 on every panel; Vaul and Sonner retimed in `index.css` (decision 8); the sheet kept mounted until its close ends.
- **Task:** 4.19 (4.20 keeps the capture sheet mounted until it has slid away).

#### 12. The feed's first JavaScript is 196.81 KB, so Motion doesn't fit
- **Seen by:** MO-07. Reach: everyone. Size S.
- **Screen:** Journal feed, first load.
- **Evidence:** the entry chunk is 169.77 KB gzip, but `index.html` preloads five chunks it imports statically (27.04 KB more), so the real total is 196.81 KB: 3.19 KB under the 200 KB budget (design.md §6). Motion 14.14's smallest set (LazyMotion with `m`) is 15.5 KB gzip; with `domAnimation` it is 38.6 KB.
- **Fix:** no `motion/react` in any module the feed or the shell loads at start; quiet motion is CSS. A budget script counts the preloaded chunks and fails CI over 200 KB (decision 9).
- **Task:** 4.19.

#### 13. "← Journal" loses the reader's place
- **Seen by:** BM-07. Reach: everyone. Size S.
- **Screen:** the entry view's back link (`/entries/:id`), F-08.
- **Evidence:** from an entry opened 1,800 px down the feed, "← Journal" returns to the top (it is a push to `/`, `TopBar.tsx:15`), while the browser's Back keeps 1,800. The installed app (Phase 2) has no browser Back.
- **Fix:** when the page before is the place the link names, go back in history, so ScrollRestoration keeps the place (decision 32).
- **Task:** 4.27.

#### 14. Toasts use the phone's system font
- **Seen by:** UX-06 (lowered from high). Reach: everyone who sees a toast. Size S.
- **Screen:** toasts on the Journal (a backdated save, a seal, a photo dump), F-04.
- **Evidence:** Sonner 2.0.8 sets `font-family: ui-sans-serif, system-ui, …` on its toaster, so the toast and its *Go there* button render in Segoe UI or SF Pro: a third typeface (D-40). [UX-06](evidence/ux-designer/UX-06-toast-system-font-no-year.png).
- **Fix:** `font-text` on the toast and its buttons.
- **Task:** 4.19.

#### 15. The first letter vanishes after the first entry
- **Seen by:** FT-07. Reach: everyone, once. Size S.
- **Screen:** first run (`/` with no entries), F-01.
- **Evidence:** the letter card lives only on the empty feed (`FeedStates.tsx:68`), so taking the primary action removes it without the user choosing. F-01 step 3 offers it after the first entry; D-33 puts it at the end of the first-run screen. [FT-07](evidence/first-time-user/FT-07-letter-gone-after-first-entry.png).
- **Fix:** keep the card, below the first entry, until the letter is written or skipped (decision 14).
- **Task:** 4.22.

#### 16. Moving between screens is a cut
- **Seen by:** MO-10. Reach: everyone. Size M.
- **Screen:** feed to an entry, a week, an Era or a Loot Drop page; the Timeline to an entry; Back. F-08.
- **Evidence:** a Timeline row opens its entry with the URL at 191 ms and the photo at 399 ms, with no transition; on a first visit the old screen stays while the chunk loads. Back restores the scroll exactly (feed 2397 → 2397).
- **Fix:** the new screen fades in and rises 8 px; Back fades only. CSS on the route's container, never a document view transition, because one ignores taps while it runs (decision 6).
- **Task:** 4.27.

#### 17. Write adds a menu before every entry
- **Seen by:** DW-02. Reach: everyone. Size M.
- **Screen:** the tab bar's Write menu, F-02.
- **Evidence:** every entry starts with Write and a menu that opens upward; New entry, the most used item, is the furthest from the thumb (157 px above Write). [DW-02](evidence/daily-writer/DW-02-write-menu-extra-step.png).
- **Not taken**, because opening New entry straight from Write changes DESIGN.md §4 Shell and CLAUDE.md's design rules, which you chose (D-41). Reversing the menu on phones only would make the phone and the keyboard order disagree. The caret fix (#9) removes the extra tap that hurt most (decision 25).

#### 18. Save sits in the far corner, and the keyboard would cover the add bar
- **Seen by:** DW-03. Reach: everyone. Size M.
- **Screen:** capture on a phone with the keyboard up, F-02.
- **Evidence:** Save is top right (x 291 to 359, y 6 to 50), the hardest reach for a thumb. A drawn 336 px keyboard covered the whole add bar. No real keyboard was tried. [DW-03](evidence/daily-writer/DW-03-save-top-right-keyboard.png).
- **Not taken**, because docking the add bar and Save above the keyboard redesigns DESIGN.md §4 Write, and the evidence is a drawn keyboard. Check on a real iPhone and Android phone first (decision 26).

#### 19. A Loot Drop opening, and sealing, have no moment
- **Seen by:** MO-06, MO-14, BM-09 (low). Reach: most. Size M.
- **Screen:** the Loot Drop page, the feed, capture's seal; F-06, F-07.
- **Evidence:** when a Loot Drop opens on screen, the sealed card becomes the entry in one frame and the text below moves (layout shift 0.025); the Opened row arrives above the viewport. An opened Loot Drop's page draws the whole trail at once; only the twinkle moves. After a seal the sheet vanishes and the sealed card is simply there. Neither benchmark has a sealed entry, so this moment can be memoirist's own. [MO-06 before](evidence/motion/MO-06-lootdrop-before-open.png), [MO-06 after](evidence/motion/MO-06-lootdrop-after-open.png), [BM-09](evidence/benchmarks/BM-09-opened-loot-drop-static.png).
- **Fix:** the two signature moments of DESIGN.md §7 (decision 5).
- **Task:** 4.28.

#### 20. The discard question contradicts "Draft saved"
- **Seen by:** FT-08. Reach: most. Size S.
- **Screen:** capture's discard question, F-02.
- **Evidence:** the bar says "Draft saved 11:46 pm", then Cancel asks "Discard this entry? What you've written since the last save will be lost." [FT-08](evidence/first-time-user/FT-08-discard-vs-draft-saved.png).
- **Fix:** "Discard this entry? It isn't saved yet, so the text, photos and voice notes here will be deleted." For an edit: "Your changes since you opened it will be lost."
- **Task:** 4.20 (new entry), 4.21 (edit).

#### 21. A photo-only entry shows "Photo" under its photo
- **Seen by:** FT-09. Reach: most. Size S.
- **Screen:** Journal feed, photo-only entries (F-19).
- **Evidence:** each photo dump entry shows a grey "Photo" line, which reads like leaked alt text. [FT-09](evidence/first-time-user/FT-09-photo-label-under-photo.png).
- **Not taken**, because DESIGN.md §4 Feed asks for the display title on an entry with no title or caption. Task 4.22 makes that line the link into the entry (#1), which gives it a job (decision 24).

#### 22. The photo dump needs a second tap, and a photo can't be left out
- **Seen by:** DW-08, FT-15. Reach: some. Size M.
- **Screen:** the photo dump sheet, F-19.
- **Evidence:** Photo dump opens a sheet with only *Choose photos*; the picker needs a second tap. In the plan the thumbnails are plain images, so a wrong pick means Cancel and starting again. [DW-08](evidence/daily-writer/DW-08-dump-picker-needs-second-tap.png), [FT-15](evidence/first-time-user/FT-15-dump-plan-no-remove.png).
- **Fix:** open the picker from the Write menu's tap; each plan thumbnail gets an options button with *Leave out*.
- **Task:** 4.24.

#### 23. A toast with *Go there* is gone in 4.3 s
- **Seen by:** FT-05. Reach: some. Size S.
- **Screen:** the toast after a photo dump or a backdated save, F-19.
- **Evidence:** the dump's toast lasted 4,288 ms, and focus was on `body`, so a keyboard user can't reach *Go there* in time (WCAG 2.2.1). [FT-05](evidence/first-time-user/FT-05-go-there-toast.png).
- **Fix:** a toast with an action stays 10 s, pauses while hovered or focused, and has a close button (decision 19).
- **Task:** 4.23.

#### 24. Toasts say "in 2 weeks" and leave out the year
- **Seen by:** UX-13. Reach: some. Size S.
- **Screen:** toasts after a photo dump or a backdated save, and Recently deleted's *Restored to the week of …*; F-19.
- **Evidence:** "Filed 3 entries in 2 weeks, from the week of 10–16 June" for photos from 2019. "In 2 weeks" reads as two weeks from now. [UX-13](evidence/ux-designer/UX-13-dump-toast-in-2-weeks.png).
- **Fix:** "Filed 3 entries across 2 weeks, starting 10–16 June 2019"; a week names its year when it isn't this year, in every toast and notice.
- **Task:** 4.23.

#### 25. Last night's draft is labelled as saved this morning
- **Seen by:** DW-06. Reach: some. Size S.
- **Screen:** capture with a restored draft, F-02.
- **Evidence:** a draft written at 11:40 pm came back the next morning as "Draft saved 7:30 am", because opening it saves it again. [DW-06](evidence/daily-writer/DW-06-last-nights-draft.png).
- **Fix:** don't rewrite the draft until it changes, and say "Draft from 11:40 pm yesterday".
- **Task:** 4.20.

#### 26. On this day closes after Back, and a memory doesn't say how long ago
- **Seen by:** BM-05. Reach: some. Size S.
- **Screen:** the feed's *On this day* row and an entry opened from it, F-08.
- **Evidence:** after opening a memory and coming back, the row is closed again. The memory's page doesn't say "1 year ago", and nothing leads to the next memory. [BM-05](evidence/benchmarks/BM-05-memory-page-no-years-ago-or-next.png).
- **Fix:** keep the row open for the session; show "1 year ago" and a *Next from this day* row on a memory opened from it. Never day by day: only days with memories exist (D-32).
- **Task:** 4.22.

#### 27. A date-unknown entry's own page has no badge
- **Seen by:** UX-11. Reach: some. Size S.
- **Screen:** entry view of a date-unknown entry, F-19.
- **Evidence:** its page shows the guessed date as fact, with only Delete; the badge is on the feed card only. [UX-11](evidence/ux-designer/UX-11-date-unknown-entry-page.png).
- **Fix:** the *Date unknown, fix it* badge on the entry view too (F-19, D-34).
- **Task:** 4.21.

#### 28. Inner screens on a laptop have no back link
- **Seen by:** UX-09. Reach: some (laptop). Size S.
- **Screen:** the week, entry, Loot Drop, Era, Templates, Tags and Recently deleted screens at 1440 px, F-15.
- **Evidence:** at 1440 px these screens start with their heading; the round 3 mockup shows "← Journal" with Edit on the right. [UX-09](evidence/ux-designer/UX-09-laptop-week-no-back-link.png).
- **Fix:** the back link at the top of the column, with the screen's one quiet action on the right (decision 31).
- **Task:** 4.27.

#### 29. On this day shows icons, not pictures
- **Seen by:** BM-04. Reach: some. Size M, backend.
- **Screen:** the feed's *On this day* row, F-08.
- **Evidence:** the row shows a grey icon where DESIGN.md §4 asks for a 40 px thumbnail. The list carries no picture link, and the code comment's second reason (a thumbnail too big for the tile) went with D-43. [BM-04](evidence/benchmarks/BM-04-on-this-day-icon-tiles.png).
- **Fix:** add the first photo's `thumbnailUrl` to each row of `GET /entries/on-this-day`, built by `EntryMapper.toSummary`, and draw it (decision 22).
- **Task:** 4.26.

#### 30. Extending a seal asks "Seal this Loot Drop?" and hides the old date
- **Seen by:** UX-10, with FT-16 (low: the seal confirmation repeats the panel). Reach: few. Size S.
- **Screen:** the Loot Drop page's *Extend the seal*, and capture's seal confirmation; F-06, F-07.
- **Evidence:** the extend confirmation reuses the seal's title and text and never says the date it replaces; afterwards nothing is announced. The seal confirmation says the panel's sentence again, three layers deep. [UX-10](evidence/ux-designer/UX-10-extend-says-seal-this.png), [FT-16](evidence/first-time-user/FT-16-seal-confirm-repeats-panel.png).
- **Fix:** "Extend the seal?" with both dates ("It will open on Friday 3 December 2027 at 9:00 am instead of Sunday 3 January 2027, in 365 days."), then "Seal extended. Opens Fri 3 Dec 2027." Drop the repeated sentence from the seal confirmation, keeping F-06's date in words and "You can still delete it."
- **Task:** 4.23.

#### 31. The sealed Loot Drop page sits at the left on a laptop
- **Seen by:** UX-07 (lowered from high). Reach: few. Size S.
- **Screen:** a sealed Loot Drop page (`/entries/:id`) at 1440 px, F-07.
- **Evidence:** the block spans x 296 to 928 with about 500 px of blank page to its right, because it is centred only inside the 696 px column. DESIGN.md §4 and design.md §10 say it is one centred block. [UX-07](evidence/ux-designer/UX-07-laptop-loot-drop-not-centred.png).
- **Fix:** centre it in the space right of the side nav, at most 640 px wide.
- **Task:** 4.27.

#### 32. The Timeline's *Try again* needs two presses
- **Seen by:** UX-12. Reach: few. Size S.
- **Screen:** Timeline (`/entries`) offline, F-14.
- **Evidence:** in 3 of 3 runs the first press refetched only the timeline, and the user query's error kept the block up. The Journal and the week recover in one. [UX-12](evidence/ux-designer/UX-12-timeline-still-cant-reach-after-retry.png).
- **Fix:** one *Try again* that refetches every failed query on the screen.
- **Task:** 4.25.

### Low

| # | Finding | Screen | Seen by | Reach | Fix | Task |
|---|---|---|---|---|---|---|
| 33 | Save waits for four refetches before the sheet closes (0.46 to 0.93 s at 1x, 2.48 s at 4x) | Capture | DW-12 | everyone | Close when the save succeeds; let the refetches run | 4.20 |
| 34 | Outlines turn into content in one frame | Feed and list screens while loading | MO-11 | everyone | Fade the content in (`quick`), only when the outline was shown | 4.25 |
| 35 | The half-lit moon looks like a light/dark switch ([FT-14](evidence/first-time-user/FT-14-moon-looks-like-toggle.png)) | Top bar | FT-14 | everyone | **Not taken:** it changes the approved moon drawing (D-41) on one guess, and it isn't styled as a control (decision 27) | — |
| 36 | 19 controls on the new-entry sheet before typing; Tag and Song twice ([FT-10](evidence/first-time-user/FT-10-capture-first-screen.png)) | Capture (phone) | FT-11 | everyone | **Not taken:** it changes DESIGN.md §4 Write, which you chose (decision 27) | — |
| 37 | The laptop swipe glides about 810 ms after an arrow press | Entry view and feed at 1440 px | MO-12 | some | Lower Embla's `duration` until it settles in 300 ms or less. *Updated 2026-12-03 (task 4.19): no `duration` settles in 300 ms without overshooting, so Embla jumps and a CSS transition on the track does the glide (D-44)* | 4.19 |
| 38 | Sections on You are 16 px apart, the same as inside a section | You (`/settings`) | UX-16 | some | 32 px between sections (design.md §1) | 4.25 |
| 39 | An Era's length wraps mid-phrase ("1 year, 1 / month") ([UX-17](evidence/ux-designer/UX-17-eras-length-wraps.png)) | Eras (`/eras`) | UX-17 | some | Keep the dates together and the length together | 4.25 |
| 40 | The "In New job" link is 52 × 18 px | Week summary | UX-18 | some | A 44 px row | 4.25 |
| 41 | The chip row ends flush at the screen edge (taste inspector: edge-text) | Timeline | UX-20 | some | End padding and `scroll-padding-inline-end` | 4.25 |
| 42 | The add tile says only "Add" | Capture (laptop) | UX-21 | some | "Add photos" | 4.20 |
| 43 | Layout shift 0.063: the Recently deleted row shows under the outline, then drops ([MO-08](evidence/motion/MO-08-timeline-foot-row.png)) | Timeline | MO-08 | some | Show the row only after the list | 4.25 |
| 44 | The list appears in one frame while the chevron turns | *On this day* row | MO-13 | some | Open with grid rows and a fade (DESIGN.md §7) | 4.22 |
| 45 | A voice note shows no length ([FT-12](evidence/first-time-user/FT-12-voice-note-no-length.png)) | Feed voice note row | FT-12 | some | Store the length the recorder knows and show it (DESIGN.md §4); backend (decision 22) | 4.26 |
| 46 | An Era's stats show only weeks and entries ([UX-19](evidence/ux-designer/UX-19-era-stats-no-photos.png)) | Era page | UX-19 | some | Add photos and voice notes, counted without sealed entries; backend (decision 22) | 4.26 |
| 47 | A different *Can't reach memoirist* block ([UX-15](evidence/ux-designer/UX-15-inner-cant-reach-block.png)) | Week, Timeline, Era, You offline | UX-15 | few | One block on every screen | 4.25 |
| 48 | A view transition still runs under reduced motion: the global rule doesn't reach `::view-transition-*` | Every screen (future) | MO-09 | none today | Extend the rule now, so any later view transition honours it | 4.19 |

## What each reviewer saw

### Senior UX designer

They walked every Phase 1 screen at 375 px (touch) and 1440 px, in light and dark. They ran `audit.mjs` on 15 screens in both modes and the taste inspector on five, read the round 3 mockups beside the app, and went through every action from start to finish: saving today and backdated to 2019, sealing, extending, deleting, restoring and erasing, a photo dump of four photos, an Era's whole life, a starter template, a tag, a week's rename, close and reopen, and the display name. They opened and closed every dialog by keyboard, faked the first run and a dropped connection, and loaded the app with reduced motion. Everything they made was erased.

| Measurement | Value |
|---|---|
| `audit.mjs`, 15 screens × light and dark × 375 and 1440 | One failing check: feed images (worst 2.1x at 375, 3.2x at 1440) |
| First photo on the phone feed | 258 px (32%); the budget is 284 px |
| Dialogs and menus returning focus to their trigger | 14 of 15 (capture returns it to `body`) |
| Focus trapped in open dialogs | 13 of 13 |
| Unnamed controls, images without alt | 0 and 0, on 15 screens at both widths |
| New entry after a save for today | y = 1796 px with scrollY 0, no toast |
| Era delete | Still on `/eras/<id>` at +0.5, +1.5 and +4 s |
| Laptop sealed Loot Drop block | x 296 to 928; 512 px blank to its right |
| Timeline *Try again* presses to recover | 2, in 3 of 3 runs |
| Week summary's Era link | 52 × 18 px |
| Reduced motion | 0 running animations; "twinkle: running" without it |
| Taste inspector | Timeline fails edge-text; every laptop screen warns about the canvas right of the column, which DESIGN.md §3 defends |

Against the taste checklists (used as checklists only; the chosen look wins), each screen answers one question and keeps the accent on actions and Loot Drops. The biggest gap is substance, not style: the entry view, where a memory is read, has no Edit, no way back to its week, and an untitled entry's date said twice.

### First-time user

They knew only "a private journal that files itself into weeks and chapters of your life". Condensed from their narration:

- **First open (F-01).** The half-lit moon looked like a dark-mode switch, and cost two seconds. Then the screen reassured them: "Your journal starts here. Each week files itself." They loved the letter card and planned to come back to it after their first entry, but the card was gone once they had saved one.
- **A quick entry (F-02).** The sheet felt busy: 19 controls before a word, with Tag and Song twice. Focus was on Cancel, so they had to tap the text. "Draft saved 11:46 pm" and then "What you've written since the last save will be lost" made them hesitate for four seconds. The entry saved with no "saved", and went below the morning's entry.
- **Photos and a voice note (F-03).** Recording was a small delight: a gold stop square, a live waveform, a timer. In the feed, the note had no length, and tapping the entry did nothing. Saving while still recording lost the recording.
- **Sealing (F-06).** "Loot Drop" meant nothing at first, but the panel explained it beautifully. The confirmation repeated the panel, three layers deep. The toast after sealing was the only feedback for any save. The Loot Drop page, with the travelling star and "Its light is still on its way to you", was the best moment in the app.
- **Photo dump (F-19).** The dated plan delighted them. They couldn't drop one wrong photo. The toast vanished before they reached *Go there*. "Add words to them later" wasn't true, and a dump entry's page said its date twice.
- **On a laptop** everything held together. Focus fell to `body` after every Save, Seal and Escape (4 of 4).

What reassured them: the plain copy about sealing, the dated photo plan, the Era explanation and no streaks. What they'd fix first: the lost voice note, focus falling to the page, the missing Edit behind "Add words later", and the vanished first letter.

| Measurement | Value |
|---|---|
| Capture open, first time (dev server) | 1,633 ms |
| Quick text save | 995 ms (first entry 1,671 ms) |
| Photo and voice entry save | 1,259 ms |
| Taps for a quick text entry on a phone | 4, plus typing |
| Taps to seal a new entry | 7, plus typing |
| Tabs from capture open to the text (laptop) | 5 |
| Controls on a new-entry sheet before typing | 19 |
| Photo dump of 4 photos, filing | 2,537 ms |
| *Go there* toast lifetime | 4,288 ms |

### Daily writer on a phone

Memorist's bar is a line logged in seconds. They timed each flow at 375 × 812 with touch, at 1x and with Chrome's 4x CPU slow-down. Human time is estimated (1 s a tap, 1.2 s a choice, 3 characters a second); app time is measured on the dev server.

| Flow | Steps | App time, 1x | App time, 4x CPU | Total with human time | Where it landed |
|---|---|---|---|---|---|
| One line: "Coffee with Sam, finally." | 5: Write, New entry, a tap into the text, the line, Save | 5.9 s (cold load 2.54, first capture open 2.31, Save 0.93) | 16.2 s (Save 2.48) | 18.4 s | In view (an empty week); no toast, focus on `body` |
| A photo and a line | 8 | 4.0 s (Save 1.02) | 25.9 s (Save 11.1; other runs 11.6 and 17.3) | 19.9 s | y = 1430, off screen; no toast |
| Photo dump, 6 photos, no dates | 6 | 12.8 s (filing 9.66) | 56.3 s (filing 43.0) | 24.2 s | Not on the first screen |
| Next morning: a line for yesterday | 7 (no Edit, so a new backdated entry) | 2.7 s (Save 0.46) | — | 22.4 s | y = 2655, 8 entries down; no toast |

Other things they measured:
- Focus on open is Cancel. The text is the fourth row (y = 246), after 6 tab stops.
- The Write menu opens upward: New entry at y = 592, Photo dump 640, Diary page 688, Write at 749.
- On a day with 10 entries, a new line landed 2,936 px down, with no toast, no live message and focus on `body`.
- The capture sheet slides in over 0.5 s (instant with reduced motion).
- Last night's draft came back as "Draft saved 7:30 am".

Their verdict: the memory date, tags and templates stay out of the way. The cost of a quick line is the extra tap into the text, the Write menu, a Save in the far corner, a photo save that does its work after the tap, and a Save that confirms nothing. After tasks 4.20 and 4.24, a quick line is three taps and typing, and a photo save only uploads.

### Benchmarks

They compared memoirist with Memorist: Pocket Journal (the main benchmark, an iPhone micro-journal) and Day One, from public pages only: no install, no sign-in. The App Store screenshots have no captions, so nothing here judges how either app looks or moves.

| Pattern | Source | Taken? | memoirist |
|---|---|---|---|
| Tap + and start typing | Memorist 7.0.7 notes; Day One help | Yes | Keep the Write menu (D-41); the caret is in the text when New entry opens (#9) |
| The timeline updates right after a save | Memorist 7.2.0 | Yes | Also bring the entry into view and focus it, because a week reads oldest first (#8) |
| A short confirmation that something arrived | Memorist 7.1.9 | Yes | Announced, and a toast only when the entry can't be shown (#8) |
| Tap the current tab to go back to the top | Memorist 7.2.4; Day One views guide | Already | Journal 2500 → 0, Timeline 900 → 0. Also keep the place on coming back (#13) |
| One line is a full entry; no streaks, no guilt | Memorist listing | Already | D-32 |
| Every photo lands, even mid-upload | Memorist 6.4, 7.1.6 | Already | D-23's retry and remove; add a count (#4) |
| VoiceOver reads confirmations | Day One iOS 2026.23 | Yes | memoirist announces nothing after a save today (#5, #8) |
| Writing saves itself every few seconds | Day One iOS 2026.24 | Already | The local draft (D-23) |
| Use a photo's date for the entry | Day One help | Already | D-34's one-tap offer |
| On This Day leads with photos and moves between dates | Day One features and Today view | Yes | Pictures in the row (#29), keep it open and lead to the next memory (#26); never day by day (D-32) |
| A ready-made first entry | Memorist 7.0.1, 6.3, 7.2.7 | No | memoirist holds only the user's own words; the first letter instead (D-33) |
| A Today prompt with a mic on the home screen | Memorist 7.0.4, 7.2.5 | No | The first-screen budget keeps the feed for entries (design.md §3) |
| A shimmering skeleton | Memorist 6.3 | No | Static outlines after 300 ms (DESIGN.md §7) |
| Streaks and a streak calendar | Day One | No | D-32 |
| Daily Chat with the journal | Day One 2026.7 to 2026.22 | No | D-21 |
| Nudges about people not mentioned lately; usage stats | Memorist | No | D-32, D-39 |
| Text colours | Day One 2026.22 | No | One accent (D-40); TipTap is StarterKit and Link only |
| Weather, location and a map | Day One listing | No | Not in the README; GPS is Q19 |
| An end-to-end encryption claim | Memorist listing | No | memoirist's AI runs on the server (COMPETITOR_NOTES §3) |
| Haptics | Memorist v2 | Later | Web vibration works only on Android; Phase 5 |
| A daily On This Day reminder, a Quick Entry widget, a Media view, search as you type | Day One; Memorist 7.1.4, 7.1.6 | Later | Outside Phase 1 (see [Ideas outside Phase 1](#ideas-outside-phase-1)) |

Sources: [Memorist on the App Store](https://apps.apple.com/us/app/memorist-pocket-journal/id6754391906), [memorist.me](https://memorist.me/), [memorist.me/journal.html](https://memorist.me/journal.html), [Memorist's release notes](https://memorist.me/pages/whats-new.html), [Memorist on Product Hunt](https://www.producthunt.com/products/memorist), [Day One on the App Store](https://apps.apple.com/us/app/day-one-journal-private-diary/id1044867788), [Day One iOS release notes](https://dayoneapp.com/guides/release-notes/ios-release-notes/), [Day One for iOS](https://dayoneapp.com/guides/day-one-ios/), [creating entries](https://dayoneapp.com/guides/day-one-ios/creating-entries-in-day-one-for-ios/), [journal views](https://dayoneapp.com/guides/day-one-ios/journal-views-in-day-one-for-ios/), [On This Day view](https://dayoneapp.com/guides/tips-and-tutorials/on-this-day-view/), [On This Day](https://dayoneapp.com/guides/tips-and-tutorials/on-this-day/), [On This Day feature](https://dayoneapp.com/features/on-this-day/), [Today view](https://dayoneapp.com/?p=2043), [dates and locations from photos](https://dayoneapp.com/guides/day-one-ios/setting-the-date-time-and-location-with-photos/) (a search summary only).

### Motion

They listed everything that moves, watched it with and without reduced motion, measured what motion would cost, and drafted a spec. The spec in DESIGN.md §7 is built from that draft.

| What moves today | How | Against the spec | Reduced motion |
|---|---|---|---|
| The star's twinkle | 3.2 s loop on sealed cards, the Loot Drop page and first run | Kept: the one loop (§5) | Still |
| Capture sheet on a phone (Vaul 1.1.2) | Up in 500 ms, scrim 500 ms; closing is a cut | Over budget; no exit | Instant |
| Menus, popovers, dialogs, alert dialogs, the seal panel | Nothing: one frame | DESIGN.md asked for 200 ms | — |
| Toasts (Sonner 2.0.8) | 400 ms | Over budget | Sonner's own rule |
| Laptop swipe arrows (Embla) | About 810 ms | Over budget | One jump |
| Photo tray reorder (dnd-kit) | 200 ms | Fine | Instant (global rule) |
| On this day chevron | 200 ms; the list appears in one frame | List needs motion | Honoured |
| Outlines to content | One frame | Needs a fade | — |
| Screen changes | Cuts | Need motion | — |
| A saved entry in the feed | No motion | Needs a rise-in | — |

| What it costs | Value |
|---|---|
| Feed's first JavaScript: entry chunk | 169.77 KB gzip |
| Plus the five chunks it preloads | 196.81 KB gzip (3.19 KB under 200) |
| Capture chunk (lazy) | 209.58 KB gzip |
| Motion: LazyMotion + `m` | 15.5 KB gzip (the docs say about 5) |
| Motion: + AnimatePresence + MotionConfig | 17.5 KB gzip |
| Motion: + `domAnimation` / `domMax` | 38.6 / 53.7 KB gzip |
| React 19.3.1's `<ViewTransition>` | 0 KB, but a document view transition ignores input while it runs |
| Layout shift at 375 px | Feed 0; Timeline 0.0631; Loot Drop page 0.0013; Era 0.0001; a Loot Drop opening on screen 0.025 |

Where the spec differs from their draft:
- **Token names.** Durations are `--duration-*`, which reads naturally in `duration-(--duration-base)`, instead of `--motion-*` (decision 3).
- **Menus arrive in 200 ms, not 150.** That keeps DESIGN.md's earlier "200 ms, ease out" for menus and panels, and leaves 150 ms for everything leaving.
- **Screen changes.** Their draft put a View Transition around `<Outlet/>`. The spec uses a CSS entrance on the new screen instead, because a document view transition makes the page ignore taps while it runs, and the brief says nothing may delay input (decision 6).
- **Left out:** the optional Era cover growing into the Era page, pausing the twinkle off screen, and staggered rise-ins after a photo dump (decision 29).
- **Old screenshots.** `evidence/motion/` also holds nine screenshots from an earlier run whose numbers don't match these ids; they are not linked here (decision 34).

## Refuted findings, and severities the skeptic changed

Nothing was refuted. Every high finding was reproduced, by a walk or by the code.

| Finding | Change | The skeptic's reason |
|---|---|---|
| UX-05 | high → medium | The repeated date and the missing week link are friction, not a blocked flow. (FT-04, the same defect, stayed high under its own skeptic: a visible break of a design rule. The merged item #3 takes high, decision 35.) |
| UX-06 | high → medium | The toast stays about 4 s, the system font is a sans close to Instrument Sans, and nothing is blocked |
| UX-07 | high → medium | An inconsistent laptop layout; nothing blocked or lost |
| DW-01 | high → medium | One extra tap, not a block; focus does stay inside the sheet |
| DW-04 | high → medium | Nothing is lost; D-23 G-04 chose a toast only for backdated saves |
| BM-01 | high → medium | The save works and the entry is in the feed; this is missing feedback |

The skeptics also corrected four recommendations:
- **UX-01:** DESIGN.md has no rule to focus a screen's `h1`. The app's pattern is to focus `#main`, as AppShell and DeleteEntryDialog do (decision 15).
- **UX-05:** keeping the date as the heading and dropping the duplicate line follows the rule as well as D-24's display title does (decision 16).
- **DW-01:** iOS won't raise the keyboard from focus set outside the tap, so the hidden-input relay is optional extra work (decision 33).
- **DW-04:** a toast on every save goes further than G-04, so it is a decision for you (decision 12).

## Ideas outside Phase 1

Each would change the README or a decision, so none is built (decision 30). If you adopt one, the README needs a line.

| Idea | From | Why not now |
|---|---|---|
| An opt-in *On this day* reminder, only on days with memories, carrying no content (like D-32's emails) | BM-10 | Phase 1 has no notifications; emails are Phase 2, push is Phase 5 |
| A long-press *New entry* shortcut and a share target that opens Photo dump (R-65) | BM-11 | The installable app is Phase 2 (D-31); `/?write=entry` already works |
| Reply to an *On this day* memory (R-63) | BM-12 | D-33 allows replies only to opened Loot Drops; widening it is your decision |
| A view of every photo, by Era, never with placeholders for empty days | BM-13 | Not in the README |
| Search with results as you type | BM-14 | Search by word is Phase 4 (D-29) |
| Haptics on save and seal | Benchmarks | Phase 5 (on your phone); web vibration is Android only |

## Not taken, inside Phase 1

| Finding | Why not | Decision |
|---|---|---|
| FT-09: no line under a photo-only entry | DESIGN.md §4 asks for the display title; it becomes the entry's link | 24 |
| DW-02: Write opens New entry directly, or a reversed menu | Changes DESIGN.md §4 and CLAUDE.md's design rules | 25 |
| DW-03: Save and the add bar above the keyboard | Redesigns DESIGN.md §4 Write; untested on a real keyboard | 26 |
| FT-11: fewer controls on the sheet | Redesigns DESIGN.md §4 Write | 27 |
| FT-14: a ring around the moon | Changes the approved moon on one guess | 27 |
| Ctrl/Cmd+Enter to save (FT-10, BM-03) | TipTap's StarterKit already uses it for a line break | 28 |
| An Era cover growing into the Era page (motion draft) | Needs a view transition (decision 6) | 29 |
| Pausing the twinkle off screen (motion pattern) | No cost was measured, and a hidden tab already stops it | 29 |
| Staggered rise-ins after a photo dump (motion draft) | A stagger is a showy pattern the quiet budget doesn't need; the entries rise together | 29 |
| A toast after every save (UX-08, DW-04) | D-23 G-04; the entry itself, its focus and a polite announcement confirm it | 12 |

## What already works well

Keep these:
- **The design system.** Every `audit.mjs` check but one passes on every screen in light and dark.
- **Dark mode** is its own design: charcoal, a softer gold, dialogs that read well.
- **Dialogs:** 14 of 15 put focus inside, keep Tab inside, close on Escape and return focus. Escape on a capture with text asks "Discard this entry?" with *Keep editing* first.
- **Accessibility basics:** a skip link, one `h1` per screen, sensible landmarks, no unnamed controls, no image without alt. Reduced motion stops every animation.
- **Sealing** reads well: the date in words with "in 31 days", a toast that says when it opens, and a sealed entry that never leaks (the timeline and the week show only the star, the dates and "Loot Drop").
- **Confirmations** on Recently deleted, Templates and Tags, in a status line; Recently deleted moves focus to it.
- **The photo dump's plan** groups photos by day, sorts undated ones into *Date unknown*, and its toast names where they went.
- **The first-run screen** matches the mockup and is warm.
- **Offline:** a failed save keeps the text and says "Can't reach memoirist".
- **The Loot Drop page** is the app's best moment ("Its light is still on its way to you").
- **Layout shift** is 0 on the feed, even with a slow API, and Back restores the scroll exactly.
- **Quick re-tap:** tapping Journal or Timeline again goes back to the top, as Memorist and Day One do.

## What wasn't checked

- Real phones: iOS and Android keyboards, microphone prompts, the photo picker, safe areas, HEIC. Playwright's phone emulation only.
- Real screen readers (VoiceOver, NVDA): names, roles, live regions and focus were read from the DOM.
- Production timings: every time comes from the Vite dev server; 4x is Chrome's CPU slow-down, not a real phone.
- The 768 px tablet layout.
- View Transitions beyond Chromium 159.
- Error states for `409 entry-stale`, `413`, `415`, the 20-photo limit and a tag rename `409`; more than 20 photos on one day.
- Diary page capture, Spotify search and Play, template create and edit, the Era cover picker and week soundtracks (opened, not saved).
- A real Loot Drop opening (mocked with `page.route` only) and, live, the seal and dump toasts' motion.
- Locking the phone or switching apps during a long save.
