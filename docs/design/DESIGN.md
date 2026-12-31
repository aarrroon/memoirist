# memoirist design

The look of memoirist: design 12, *Starlight refined* (D-41), inside the limits of D-40. The rules that are checked on every screen are in [`.claude/rules/design.md`](../../.claude/rules/design.md); this file holds the values and the components they apply to.

- **Picture it:** the mockup is [`explorations/round-3/directions/starlight.html`](explorations/round-3/directions/starlight.html). Open it with `#feed`, `#entry`, `#loot` and so on, and add `?mode=dark` for dark mode. Its screenshots are in `explorations/round-3/screenshots/`.
- **Build from this file, not from the mockup's code.** The mockup is plain HTML with sample data. The app uses Tailwind tokens, shadcn/ui and lucide-react (D-13).
- **Phone first.** Every screen is designed at 375 × 812 first. The laptop layout follows the phone and never drives it.

## 1. Colour tokens

Black, white and gold. Gold is the one accent: the primary action, links, focus, the selected item and Loot Drops. It never colours headings, body text or decoration. Red (`--danger`) is not a second accent: it marks only errors and destructive actions (task 4.23, D-40). Photos carry the colour; the interface stays neutral. Dark mode is designed on its own: charcoal, not black, off-white text and a softer gold. The Spotify mark takes `--ink`, so it is black in light mode and white in dark.

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--page` | `#FFFFFF` | `#161616` | The page, the top bar, the tab bar |
| `--surface` | `#F4F4F3` | `#1F1F1F` | The sealed card, the first letter, the seal panel, the selected nav item |
| `--raised` | `#EBEBE9` | `#292929` | Hover on menu rows, an Era's initial when it has no cover |
| `--ink` | `#111111` | `#EDEDED` | Text, icons, the Spotify mark |
| `--ink-2` | `#5B5B5B` | `#A3A3A3` | Secondary text, unselected tabs, chevrons |
| `--line` | `#E2E2E0` | `#2E2E2E` | Hairlines between entries and rows (decorative) |
| `--control` | `#8A8A88` | `#6B6B6B` | Borders of buttons, chips, fields and radios; the star's resting trail; swipe dots |
| `--accent` | `#8F6614` | `#E3C06A` | Primary buttons, Write, focus rings, the selected chip and segment, the active dot, Loot Drops |
| `--on-accent` | `#FFFFFF` | `#161616` | Text and icons on the accent |
| `--danger` | `#B42318` | `#F97066` | An error message; the words of a trigger that starts a destructive action (Delete, *Erase now*, in a menu too); and the fill of the button that confirms one (task 4.23, D-40). Nothing else |
| `--on-danger` | `#FFFFFF` | `#161616` | Text and icons on a filled `--danger` button |
| `--scrim` | `rgba(17,17,17,.48)` | `rgba(0,0,0,.6)` | Behind a dialog or a sheet, over everything including the nav |
| `--band` | `#111111` | `#292929` | An Era's title band |
| `--on-band` | `#FFFFFF` | `#EDEDED` | Text on the band |
| `--on-band-2` | `#C8C8C6` | `#A3A3A3` | Secondary text on the band |
| `--moon-lit` | `#D6D6D3` | `#EDEDED` | The lit part of the moon in the date line |
| `--moon-dark` | `#6E6E6C` | `#3A3A3A` | The dark part of the moon |

Measured contrast (WCAG 2), light / dark:

| Pair | Light | Dark | Needs |
|---|---|---|---|
| ink on page | 18.88 | 15.46 | 4.5 |
| ink-2 on page, surface, raised | 6.79, 6.17, 5.69 | 7.17, 6.53, 5.77 | 4.5 |
| accent on page, surface | 5.15, 4.68 | 10.35, 9.43 | 4.5 (it is also used as text) |
| on-accent on accent | 5.15 | 10.35 | 4.5 |
| control on page, surface | 3.46, 3.14 | 3.40, 3.09 | 3 (WCAG 1.4.11) |
| danger on page, surface, raised | 6.57, 5.97, 5.51 | 6.50, 5.92, 5.22 | 4.5 |
| on-danger on danger | 6.57 | 6.50 | 4.5 |
| on-band-2 on band | 11.27 | 5.77 | 4.5 |

Don't put accent text on `--raised` in light mode (4.26:1), and don't put a `--control` border on `--raised` in dark mode (2.7:1).

## 2. Type

Two typefaces, served by the app as `woff2` (D-40): **Instrument Sans** 400 and 600 for text and the interface, entry text included, and **Newsreader** 500 for titles only. Both are SIL Open Font License fonts. Task 4.1 added them as Latin woff2 files from Google Fonts, the source the user chose on 2026-11-24, in `frontend/public/fonts/` with each font's licence. That is two files, 89 KB together: one variable Instrument Sans holds 400 and 600, and Newsreader 500 keeps its optical-size axis, so titles get the display cuts. Instrument Sans is preloaded.

| Token | Size | Line height | Face and weight | Used for |
|---|---|---|---|---|
| `meta` | 12 px | 1.5 | Instrument 400 | Tab labels, "One year ago", counts under stats, "Draft saved 7:41 pm" |
| `small` | 14 px | 1.5 | Instrument 400 or 600 | Rows' second lines, the day line, the week line, tags, chips, the opening date |
| `body` | 16 px | 1.5 | Instrument 400 or 600 | Feed captions, buttons, list titles, settings rows |
| `read` | 18 px | 1.6 | Instrument 400 | An entry's own text in the entry view |
| `title` | 20 px | 1.2 | Newsreader 500 | Entry titles, the moon date line, section titles, the countdown on a sealed card, prompts in an entry |
| `heading` | 28 px | 1.2, −0.01em | Newsreader 500 | Screen titles (Timeline, Eras, a week's name, an entry's title in the entry view) |
| `display` | 40 px | 1.2, −0.02em | Newsreader 500 | Once a screen at most: an Era's name on its band, the countdown on a Loot Drop page |

Bold is 600. No italics in the interface; italic in an entry's own text is Instrument Sans italic, drawn by the browser. A title wraps to a second line before it is cut, and a feed caption is cut after three lines.

## 3. Space, shape and layout

- **Spacing:** 4, 8, 12, 16, 24, 32, 48, 64 px only. 8 inside a group, 16 between blocks, 32 between sections.
- **Corners:** `sm` 8 px (thumbnails, inputs, menu rows), `lg` 16 px (cards, the sheet's top, photos on tablet and laptop), and full (buttons, chips, the Write pill, dots, avatars). Feed photos on a phone have no corners: they run edge to edge.
- **Shadow:** one, `--shadow-float` (`0 16px 48px` at 18% black in light, 50% in dark), only on the Write menu, the seal panel, a dialog and the laptop swipe arrows.
- **Boxes** nest two deep at most. A row that is only a link (the Era and week line, a settings row) is not a box: no fill, no border, a hairline between rows.

| Width | Layout |
|---|---|
| Phone (below 48rem) | Top bar 56 px, tab bar 64 px, 16 px gutter. Photos edge to edge |
| Tablet (`md`, 48rem) | The phone layout in one column 640 px wide, centred, 24 px gutter. Photos get `lg` corners |
| Laptop (`lg`, 64rem) | A 264 px side nav with the moon line, Write and the places; the feed column (a 96 px date margin, a 32 px gap, then the entries) up to 696 px; On this day in a 320 px right rail; 48 px between columns; 32 px gutter. No tab bar, and a top bar only on inner screens, as their back-link row (§4 Shell, task 4.27). Reading text 680 px at most |

## 4. Components

### Shell
- **Top bar** (phone, 56 px, sticky, `--page`): on the feed, Timeline, Eras and You it holds the **moon date line**, a 24 px moon in the phase of the user's "today" (lit on the right when waning, as seen from Melbourne) and "Wednesday at dusk" in `title`. The part of the day is *morning* to 12:00, *afternoon* to 17:00, *at dusk* to 21:00, then *at night*. It replaces the wordmark. Inner screens show a back link naming where it goes (`body` 600, with an arrow) and at most one quiet action on the right (*Edit* on an entry and an Era, *Edit week* on a week; none on a sealed Loot Drop), its word on the gutter's edge. The screen draws its action into the bar, so it keeps the screen's own state (task 4.27). The back link goes back in history when the page before is the place it names, so the reader returns to where they were, scroll included; after a deep link or a reload, or from anywhere else, it links there (task 4.27, BM-07).
- **Back-link row** (laptop, task 4.27, UX-09): an inner screen keeps the top bar's back link and one quiet action as a 56 px row at the top of the space right of the side nav, not sticky: the link on the column's left edge, the action at the far right, its word 32 px from the screen's edge, as in the round 3 mockup. Templates and Recently deleted have no row on a laptop: the side nav lists them as places of their own, not inside You.
- **Tab bar** (phone, 64 px, fixed, `--page`, a hairline on top): five equal columns, Journal, Timeline, **Write**, Eras, You. Each is a 20 px icon over a `meta` label in `--ink-2`; the current one is `--ink` and 600. Write is a 48 × 28 accent pill with a plus, over the label "Write" in `--ink` 400. It opens a menu above it: New entry, Photo dump, Diary page.
- **Side nav** (laptop): the moon line; Write as a full-width accent pill with the same menu; Journal, Timeline, Eras, Templates; at the foot Recently deleted and You. The current item has a `--surface` fill and 600.

### Feed
- **On this day row**: 64 px, a 40 px thumbnail (`sm`: the newest memory's first picture, cropped to the square, from its 480 px thumbnail, D-43; a memory with no picture, or a picture that fails to load, shows its kind's icon in `--ink-2` on `--surface` in the same box; task 4.26), "On this day" (`small` 600) over "First night in the big room, and 1 more" (`small`, `--ink-2`), and a chevron. Tapping opens the list in place; the chevron turns down. It stays open for the rest of the visit, so it is still open after a memory and Back (task 4.22, the UI store). Each memory in the list is a link row ("First night in the big room" over "1 year ago"); its hover is `--raised`, because its tile is `--surface`. A memory opened from here says how long ago it was and leads to the next one (§6 Entry).
- **Opened row** (D-10): while a Loot Drop has just opened it takes On this day's place: the star mark in `--accent`, "A Loot Drop opened" over its display title, and a 44 px dismiss button. On this day moves below the first entry until the row is dismissed.
- **Era and week line**: 48 px, sticky under the top bar (at the top of the column on a laptop), `--page` with a hairline below. On the left the Era's 32 px cover (or its initial) and name (`small` 600) open the Era; on the right "This week · 3 entries" (`small`, `--ink-2`) with a chevron opens the week summary. Either side wraps to two lines before it is cut. A week in several Eras shows `eras[0]` here (D-22).
- **Entry in the feed**: the day line ("Monday 26 October", or "Today"; `small` 600) only on the first entry of a day; the **swipe**; then, 12 px below, the title (`title`, a link), the caption (`body`, three lines), the voice note row, the soundtrack row and the tags (`small`, `--ink-2`, each a link to the timeline filtered by it). An entry with no title and no caption shows its display title (D-24) in `small` `--ink-2`.
- **Into an entry** (task 4.22, REVIEW #1): the title is a link to `/entries/:id` in its own colour (`--ink`), with no underline until hovered. With no title, the display-title line is the link, and an untitled entry with a caption has its caption as the link (named by its display title; its own links are drawn as text there, since a link can't hold another, and work on the entry's page). A one-line title is 24 px tall, so a see-through `::before` reaches 12 px above and below it: 48 px to tap, nothing moved. A tap on a photo that isn't a swipe opens the entry at that photo (Embla stops the click that ends a drag). The keyboard's way in is the link; the photo stays out of the Tab order. A sealed card stays one link and nothing more (D-10).
- **The first letter** (task 4.22, D-33): until the letter is written or skipped, its `--surface` card (§6 First run) sits below the first entry, after a hairline, never above it (design.md §3). *Skip* gives focus to the first entry.
- **Between entries**: 24 px, a full-width `--line` hairline, 24 px.
- **On a laptop** the day moves into the margin: the weekday (`meta`) over "26 Oct" (`title`), right-aligned beside the photo.

### Swipe (photos)
- One row of photos that scrolls sideways and snaps to each photo, full width on a phone. Its height is reserved from the first photo's shape (`width` and `height`, D-17): the shape is kept between 4:5 tall and 1.91:1 wide, and the rest of the photos are cropped to it. A photo with no size gets 4:5.
- With more than one photo, 6 px dots sit 8 px below it, the current one in `--accent` and the rest in `--control`. The dots are decoration; the swipe is a group labelled "Photos, 4 photos", and each photo has its alt text.
- On a laptop, 44 px round arrows (`--page`, `--shadow-float`) sit inside the left and right edges. The arrow keys move it when it has focus.
- In the **entry view** every photo is shown whole (`contain`, on `--page`), in a frame with the first photo's shape.
- Only the first photo on a screen loads eagerly (`fetchpriority="high"`); every other image is lazy. In the feed that is the first photo of its first two entries, and none when neither has one: further down it is past the first screen (task 4.22).
- In the **entry view** opened from a photo in the feed, the swipe starts on that photo, which is the one that loads first.

### Voice note and soundtrack
- **Voice note row**: a 44 px round play button with a `--control` border, a waveform of 3 px bars in `--ink-2` (32 bars, at most 240 px wide), and the length in `meta` ("0:05"): the length the recorder measured, stored with the note (D-17, task 4.26), so it shows before the first Play; a note from before then shows none until it plays.
- **Soundtrack row**: the Spotify mark (20 px, `--ink`), "**Holocene**, Bon Iver" in `small`, and a quiet *Play* button. The player loads only when Play is tapped (D-35).

### Loot Drops
- **The drawing**, the one approved Loot Drop object (D-39, D-41): the *travelling star*. See §5 for its geometry.
- **Sealed card**: one fixed size, 112 px tall, full width inside the gutter, `--surface`, `lg` corners. A 128 px column holds the drawing at the card's progress; beside it, the opening date ("Opens Mon 25 Oct 2027", `small`, `--ink-2`) over the countdown ("in 362 days", `title`, `--accent`). When it is not under a day line, the memory date ("Sunday 25 October", `small` 600) comes first (D-10). It is one link to the Loot Drop page, labelled with everything it shows.
- **Sealed row** (week summary, timeline, Recently deleted): a 16 px star mark in `--accent` and "Loot Drop", with the memory date and "Opens 25 Oct 2027". Never a title, tags, media or a padlock.
- **Loot Drop page**: the drawing at the column's width with the past part of the trail lit, "Written 25 Oct 2026" under the star and "You" under the end (`meta`); then the countdown in `display` and `--accent`, the opening moment once in `title` ("Opens Monday 25 October 2027 at 9:00 am", with "9:00 am" kept together), a line saying nobody can open or change it before then, and *Extend the seal* (secondary) and *Delete* (quiet). On a laptop it is one block, at most 640 px wide, centred in the space right of the side nav, with equal margins (task 4.27, UX-07).
- **Opened Loot Drop**: the same drawing with the whole trail lit and "You" filled in `--accent`; "Written 27 Oct 2025" and "Opened yesterday"; the first time it is seen, the opening plays (§7, task 4.28); the title in `heading`; the text in `read`; and *Reply to past you* as the screen's one primary button (D-33).

### Controls
- **Buttons** (44 px tall, full corners, `body` 600, 16 px sides): **primary** is `--accent` with `--on-accent` text, one on a screen; **secondary** has a 1 px `--control` border; **quiet** is text only, 12 px sides.
- **Chips** (32 px tall with a 44 px hit area, `small`, full corners, `--control` border): tags, filters and the date and template picks in Write. A selected chip is filled with `--accent`.
- **Rows**: 56 px at least, a hairline between them, a chevron when they open something. Variants: settings rows (label, value in `--ink-2`, chevron); the **contents list** on an Era page (the week's name, a dotted leader of 2 px `--control` dots, "3 entries"); week bars (day "Mon 19", display title, media counts); timeline rows (the date in `title` over the weekday in `meta`, then the display title and a second line of media counts and tags).
- **Stats row**: up to four figures in `title` over their labels in `meta`, split by hairlines, never in a box.
- **Destructive actions** (task 4.23, D-40; the user pressed Delete by accident when nothing marked it): a trigger that starts one (Delete, *Delete entry*, *Erase now*, *Delete* in Edit Era and Edit template, a tag's *Delete*, capture's *Delete the entry*, the ⋯ menu's *Delete* with its icon) keeps its quiet or secondary shape with its words in `--danger` (`tone="danger"` on the Button). It still asks first. The question's confirming button (Delete, Erase, *Delete Era*, *Delete template*, *Delete tag*, Discard) is filled `--danger` with `--on-danger` text (`variant="danger"`); its other answer (*Keep it*, *Keep editing*) stays secondary or quiet. A delete then offers *Undo* in a toast (§7).
- **Toasts** (task 4.23): one toaster for the app, above the tab bar, loaded on the first notice. A toast with an action (*Go there*, *Undo*) stays 10 s, pauses while hovered or focused, and has a close button (×, 44 px) at its end; one without an action keeps Sonner's few seconds.
- **Status lines** (task 4.23, the UX run's decisions 15 and 20): a change made in place says so in a polite line (`role="status"`), as Tags does: "Week closed. You can still add to it.", "Week reopened.", "Week saved.", "Era saved.", "Seal extended. Opens Fri 3 Dec 2027." When the action took its own button away (a restore, an erase, a starter's *Add*, *Delete Era* on the Eras list), the line takes focus (`tabIndex -1`); when the screen changed, `#main` takes it. A week of another year names its year in every toast and notice ("10–16 June 2019").
- **Radios** in a list: the whole row is the label; the radio is a 44 px target drawn as a 20 px ring in `--control`, with an `--accent` dot when chosen.
- **Segmented control** (Appearance): three 44 px segments inside a full-corner `--control` border; the chosen one is filled with `--accent`.
- **Hover and the pointer** (task 4.22, the UX run's decision 60): everything tappable shows the hand. One base rule in `index.css` gives `cursor: pointer` to every enabled `button`, `a[href]`, `[role=button]`, `[role=menuitem]`, `[role=menuitemradio]`, `[role=tab]`, `summary` and the label of a radio or checkbox (Tailwind 4 gives buttons the arrow); something disabled keeps the arrow. On a laptop the shared pieces answer the pointer quietly, from tokens only:
  - quiet and secondary buttons, the ⋯ button and chips: a `--surface` fill (a selected chip keeps its accent);
  - side-nav items and menu items: a `--raised` fill (the current nav item keeps its `--surface` and 600);
  - link rows (Timeline, Eras, an Era's contents, week bars, the settings list, Recently deleted's row): a `--surface` fill with `sm` corners reaching 12 px past each side, drawn behind the row (the `hover-row` utility), so nothing moves;
  - text links (titles, tags, the entry's foot): an underline.

  Colours change over `quick` (§7). Hover applies only where the pointer can hover (`@media (hover: hover)`, as Tailwind's `hover:`), so a tap on a phone leaves nothing behind, and hover is never the only sign that something can be tapped. No custom cursor: it lags, hides where a click lands and overrides the person's own settings.

### Write (F-02 to F-06)
- **Phone**: a full-screen sheet. A 56 px bar: *Cancel* (quiet), "New entry" over "Draft saved 7:41 pm" (`meta`), and *Save* (primary). Then the memory date and template chips, the title (`title`, no border), a toolbar of 44 px icon buttons (bold, italic, heading, list) between hairlines, and the editor (`body`, prompts as `body` 600). Below, photo thumbnails (72 px, `sm`) with a dashed *Add photos* tile, the voice note, tag chips and the soundtrack. While a save sends files, the bar's `meta` line counts them ("Saving… 2 of 5 photos"; "voice notes", or "files" for both) and each thumbnail or voice row says *Waiting*, *Uploading* or *Saved* in `meta` under it (task 4.24, F-03); the words appear with the tap on *Save*.
- **Opening and closing** (task 4.20): New entry, *Reply to past you* and the first letter open with the caret in the text, at the end of a restored draft; Photo dump and Diary page start on their first control. The Write menu fetches capture's code as it opens; if it hasn't arrived, the sheet's empty frame (its 56 px bar saying "Opening…") arrives in its place and the sheet fills it. A restored draft says "Draft saved 7:41 pm" when it is today's, and "Draft from 11:40 pm yesterday" (or "on Mon 30 Nov") when it isn't. Closing with something unsaved asks "Discard this entry?" with "It isn't saved yet, so the text, photos and voice notes here will be deleted." and *Keep editing* or *Discard*. Focus goes back to the control that opened capture after *Cancel*, *Discard* or Escape, to the text after *Keep editing*, and to the saved entry after *Save* (D-23). *Save* stays pressable while a recording runs: it stops it and keeps the voice note.
- **Edit** (task 4.21, F-09): the same sheet or dialog, opened from the entry view's *Edit* or the feed's ⋯ menu (Open, Edit, Seal as Loot Drop, Delete). The bar says "Edit entry" with no draft line; the form is filled from the entry as the server has it now (read again on open), with its photos and voice notes in the tray. Closing with changes asks "Discard your changes?" with "Your changes since you opened it will be lost."; with none it closes at once. Taking everything out says "Nothing is left in this entry. Delete it instead?" with *Delete the entry* (D-23). After *Save* focus goes to the entry: its heading on its own page, its card in the feed. Edit keeps no draft and never touches a New entry draft.
- **The add bar**: fixed at the bottom of the sheet, 64 px, five columns of 20 px icons over `meta` labels: Photo, Voice, Tag, Song and **Seal**, in `--accent` with the star mark, so sealing is on the first screen.
- Icons everywhere are lucide-react at 16 or 20 px (design.md §9). The moon and the star are our own drawings, not icons.
- **Seal panel**: opens from the bottom over a scrim (`--surface`, `lg` top corners): "Seal as Loot Drop" (`title`), a line saying nobody can open it until the day picked and that the wait can be made longer but never shorter, the quick dates as radio rows (In a month, In a year, On my birthday, each with its date; Pick a date), the moment it opens ("Thursday 28 October 2027 at 9:00 am"), and *Seal it* as the primary button (D-23, D-33).
- **Laptop**: a dialog up to 960 px wide over the scrim, two columns: the writing on the left; photos, voice note, tags, soundtrack and a *Seal as Loot Drop* box with the quick dates on the right (320 px).

### Title band (Era page)
The Era's cover photo (3:2, edge to edge on a phone), then a band in `--band`: the Era's name in `display`, the dates and length (`small`, `--on-band-2`), its description (`body`), its soundtrack, and a stats row (weeks, entries, photos, voice notes; photos and voice notes are left out when the Era has none, as on a week's page (chosen in the unattended task 4.26, awaiting the user's review in `docs/ux-review/DECISIONS_LOG.md`), and none of the four counts a sealed or deleted entry, task 4.26). On a laptop the cover sits above the band too, both with `lg` corners, not side by side: beside the band the cover is drawn about 320 px wide, while the API serves the original photo, so it would be over twice its drawn size (D-36, Q29; chosen 2026-11-25).

### Constellation
Every week of an Era drawn as a dot, sized by its entries (2 to 6 px, more for busier weeks), in `--ink-2`; the listed weeks are brighter (`--ink`) and joined by 1 px `--control` lines; an Era inside it (a trip) makes a small figure of its own. It is a picture only, with a text label for screen readers. The contents list below it is how a week is found.

## 5. The travelling star

One SVG file in `frontend/src/assets/` (design.md §5), drawn on a 240 × 96 grid with one stroke width, 2 px at every size (`vector-effect: non-scaling-stroke`), in token colours only, with no text and nothing rotated. The dates are HTML text beside it.

| Part | Geometry | Colour |
|---|---|---|
| Star | A four-point star 28 units across, centred on (24, 24) (the path in the mockup's `STAR`, scaled 1.1667 from a 24 grid and moved by 10, 10), with two 2-unit rays through it, 36 long upright and 32 across | `--accent` |
| Trail | A cubic curve from (44, 30) through (104, 30) and (150, 74) to (212, 74), dashed 2 on, 6 off | `--control` |
| Travelled part | The same curve from its start to the light front, drawn as its own line (a dash pattern can't measure along the curve once the stroke doesn't scale) | `--accent` |
| Light front | A 3.5-unit dot inside a 7-unit ring, at the point on the curve that is *travelled ÷ total* of its length | `--accent` |
| You | A 6-unit circle at (220, 78), a 2 px ring on `--page`; filled with `--accent` once the Loot Drop has opened (no light front then) | `--ink` |
| Specks (page only) | 14 one-unit dots placed by a seeded random, the same every time | `--ink-2` at 50% |

*Travelled* is the days from the memory date to today; *total* is the days from the memory date to the opening day, both in the user's timezone. Early in a long wait the lit part is short, and the countdown does the talking. The star scales from 100% to 86% and back every 3.2 seconds; with reduced motion it is still. Two signature moments move the drawing itself (§7, D-44): the light reaching *You* when a Loot Drop opens, and the trail drawing when one is sealed. Neither changes its geometry. The 16 to 24 px **star mark** is the star alone, filled with `currentColor`.

## 6. Screens

| Screen | Route (task 4.3 lists the first ones) | Mockup | Notes |
|---|---|---|---|
| Feed | `/` | `#feed`, `#feed-opened` | First photo no lower than 284 px on a phone (it is at 223 px) |
| Entry | `/entries/:id` (or a sheet over the feed) | `#entry` | Photos whole; *Edit* top right, the screen's quiet action in the top bar or the laptop's back-link row (§4 Shell, task 4.27), which opens capture as *Edit entry*; an untitled entry's date is its heading, said once; "In the week of 16–22 November, part of The Brunswick Years and Grampians Long Weekend. Written from the Trip day template." at the foot, each name a link; *Delete entry* (bin icon) last, below a hairline, never the only action under the text (task 4.21). Opened from *On this day* (task 4.22): "1 year ago" (`meta`, `--ink-2`) under its date, and before Delete a link row "Next from this day · 4 years ago" over the next memory's name; the last memory's row says "Back to the Journal" |
| Week summary | `/weeks/:weekId` | `#week` | Title, dates and Eras (each Era link a 44 px row, its line's height given back by negative margins so the words don't move, task 4.25); stats row; equal thumbnails, five across; tag chips with counts; one bar per entry; *Close week* at the foot; *Edit week* is the bar's quiet action (§4 Shell, task 4.27) |
| Timeline | `/entries` | `#timeline` | Tag filter chips that scroll sideways (*All entries* chosen), ending with the 16 px gutter and a 16 px `scroll-padding-inline` so a chip brought into view rests on the gutter; sticky month headings; one row per entry. On a phone only, the Recently deleted row is the last row, 32 px below the list, drawn once the last page has loaded; from `lg` the side nav's foot item is the way there (task 4.25, decision 62) |
| Eras | `/eras` | `#eras` | 64 px covers (or the initial), Eras inside another indented 24 px; *New Era*. An Era's dates and its length each stay on one line; the line may wrap only at the dot (task 4.25) |
| Era | `/eras/:id` | `#era` | Title band, constellation, contents list, *Show 91 earlier weeks*, Eras inside this one; *Edit* is the bar's quiet action (§4 Shell, task 4.27) |
| Loot Drop | `/entries/:id` while sealed | `#loot` | §4 Loot Drops |
| Opened Loot Drop | `/entries/:id` once opened | `#opened` | *Reply to past you* |
| Write | a sheet or dialog | `#write`, `#write-seal` | §4 Write |
| Photo dump | a sheet | `#dump` | Grouped by day, three across; *Date unknown* with *Change date*; *File them* (F-19). The Write menu's tap opens the picker with the sheet; *Choose photos* shows only when nothing was picked. Each thumbnail is a button whose popover offers *Leave out* until filing starts. The count under the plan: "Preparing 3 of 6 photos…", then "6 photos", then "Filing 2 of 6 photos…" (task 4.24) |
| Templates | `/templates` | `#templates` | Yours, each row its name over its prompts joined by " · " (at most two lines); the starter gallery with *Add* on each. New template and Edit template are a dialog with the name and the template's text in capture's editor and toolbar (task 4.29): a new one opens on an empty heading with no line below it (the template editor has no trailing paragraph, so a tap anywhere in the box writes a prompt), and a hint under it says "Each heading is a prompt. In an entry, a prompt left empty goes when you save." `?template=<id>` or `?template=new` opens the form from a link |
| You (settings) | `/settings` | `#you` | Display name, timezone, birthday; Appearance; Tags, Templates, Recently deleted; 32 px between the three sections (task 4.25) |
| Recently deleted | `/recently-deleted` | `#deleted` | "Erased on 26 Nov"; *Restore* and *Erase now*; a sealed one shows only its dates and *Restore, still sealed* |
| First run | `/` with no entries | `#empty` | "Your journal starts here", *Write your first entry* (primary), *Photo dump*, and the first letter, sealed for a month (D-33), which stays below the first entry once there is one, until it is written or skipped (task 4.22), and is never offered once the journal holds a sealed or opened Loot Drop (task 4.25) |
| Can't connect | any read | `#error` | "Can't reach memoirist", "Anything you were writing is still here", *Try again* (F-14). One block on every screen (`LoadError`, task 4.25): the cloud icon, the title (`title` size), one line ("Check your connection, then try again." offline, or the server's friendly sentence), and a secondary *Try again* that refetches every failed query on the screen at once. Under a screen's own heading (Journal, Timeline, Eras, You) the title is an `h2`; where the heading would come from what failed (a week, an Era, an entry) there is no "Week" heading and the title is the screen's `h1`. A week, Era or entry that isn't the user's says "Not here" with *Go to your journal* instead |

Tags (`/tags`) follow the Templates screen: rows with a rename and a delete.

## 7. States and motion

- **Loading:** every photo's space is reserved (its stored size), so nothing jumps. Lists show their rows' shapes in `--surface` only after 300 ms; a slow request shows progress after a short delay, and its button can't be pressed twice (F-14).
- **Empty:** an invitation, not an apology, with the action that fills it (the first-run screen; "No entries with this tag yet" and *Clear the filter* in the timeline).
- **Errors:** next to the field in `--danger`; a whole screen uses the *Can't reach memoirist* block (§6), the same on every screen, whose one *Try again* brings back every query that failed (task 4.25). Never technical detail.

### Motion (D-44)

Quiet everywhere: short fades and small slides, never a bounce, and nothing grows past its full size. Motion confirms what the user just did, shows a list changing, and joins one screen to the next. It never decorates. Two signature moments earn a little more: a Loot Drop opening, and sealing one. The overnight UX run chose this on 2026-12-02 from its motion review ([REVIEW.md](../ux-review/REVIEW.md#motion)), for the user to review.

**The budget**
- Nothing runs longer than 300 ms, except the two signature moments (700 ms at most) and the star's twinkle loop (§5).
- Nothing delays input. A tap during a motion acts at once, and every motion can be interrupted. That rules out a document view transition, which makes the whole page ignore input while it runs.
- No layout shift. Only `opacity` and `transform` animate, with three exceptions. A gap closing or a row opening (grid rows) moves what is below it, so it happens only straight after the user's own tap. In the signature moments the star's light is drawn along its trail (a path and a clip), inside a drawing that keeps its size, so nothing around it moves. A Loot Drop that opens in the feed is uncovered by a clip, in step with what follows it sliding down on `transform`. Layout shift stays at 0.1 or less (design.md §6).
- Leaving is quicker than arriving.
- Every duration and easing is a token. A component never holds a number of milliseconds or a curve.
- Nothing hints at a sealed entry (D-10). A sealed card moves only its star, and an opening plays only after the server has returned the opened entry.
- The feed's first JavaScript stays at 200 KB gzip or less, counting the chunks `index.html` preloads (design.md §6). `npm run budget` checks it after every build, in CI too (task 4.19). No `motion/react` in a module the feed or the shell loads at start: it is only in the Loot Drop opening's own chunk (task 4.28).

**Tokens** (`frontend/src/index.css`, in `@theme`). Tailwind's own easings are removed first (`--ease-*: initial`). Tailwind 4 has no duration namespace, so a duration is a plain theme variable used as `duration-(--duration-base)`.

| Token | Value | Used for | In a class |
|---|---|---|---|
| `--duration-quick` | `150ms` | Anything leaving, a fade, a chevron turning | `duration-(--duration-quick)` |
| `--duration-base` | `200ms` | Menus and dialogs arriving, a list item arriving, a row opening | `duration-(--duration-base)` |
| `--duration-panel` | `250ms` | Sheets and toasts arriving | `duration-(--duration-panel)` |
| `--duration-moment` | `700ms` | The two signature moments only (their whole length) | — |
| `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | Anything arriving | `ease-out` |
| `--ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | Anything leaving (short only) | `ease-in` |
| `--ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | Something travelling in view: the star's light, a gap closing | `ease-in-out` |
| `--default-transition-duration` | `var(--duration-base)` | A plain `transition` | `transition` |
| `--default-transition-timing-function` | `var(--ease-out)` | A plain `transition` | `transition` |

| Keyframe token | What moves | Length and easing |
|---|---|---|
| `--animate-fade-in` | Opacity 0 to 1 | quick, ease-out |
| `--animate-fade-out` | Opacity 1 to 0 | quick, ease-in |
| `--animate-rise-in` | Opacity 0 and 8 px down, to rest | base, ease-out |
| `--animate-menu-in` | Opacity 0 and 4 px toward its trigger (Radix's `data-side`), to rest | base, ease-out |
| `--animate-panel-in` | From below the screen's edge, to rest | panel, ease-out |
| `--animate-panel-out` | From rest, to below the screen's edge | base, ease-in |
| `--animate-twinkle` | The star, 100% to 86% and back (§5) | 3.2 s loop, ease-in-out |

**The moments**

| Moment | What moves | Length | Easing | Built with | Reduced motion |
|---|---|---|---|---|---|
| A menu or popover opens (Write, More actions, the date, tags, a photo's menu) | Fades in, 4 px from its trigger's side; fades out | in base, out quick | out, in | CSS on Radix's `data-state` | Appears and goes at once |
| A dialog or confirmation opens (the laptop's capture, every alert dialog) | Fades in, rising 8 px, as the scrim fades in; fades out | in base, out quick | out, in | CSS | At once |
| The capture sheet or the seal panel opens on a phone | Slides up from the bottom as the scrim fades in; slides down, and only then unmounts (capture's sheet and the laptop capture dialog from task 4.20). Capture's empty frame, while its code loads, arrives the same way, and the sheet then fills it without arriving again | in panel, out base | out, in | CSS (Vaul retimed from 500 ms) | At once |
| A toast | Fades in, rising 8 px, above the tab bar; fades out | in panel, out quick | out, in | CSS (Sonner retimed from 400 ms) | Appears, no movement |
| Save from capture | The sheet leaves. The page jumps (no smooth scroll) so the entry sits under the sticky Era and week line; the entry rises in once and takes focus. An entry the feed draws while the sheet still covers it waits, unseen, and rises only once the sheet has gone (task 4.20). An entry already in the upper half of the screen isn't jumped to. A seal waits for the lists to show only its sealed card before the sheet leaves; the card then takes focus and the sealing moment plays (below) | sheet out base, entry base | in, out | CSS | Jump and focus; nothing moves |
| An entry joins a list (saved, restored, filed by a photo dump, the Opened row arriving) | Rises in, once. Entries loaded from the server, and every next page, never animate. When the Opened row takes a place nothing had (On this day has no memories), the feed under it slides down 96 px from its old place, so nothing jumps (`makes-room`, task 4.28). That is only while the row's place is on screen: for a reader further down, the browser's scroll anchoring keeps what they are reading still | base | out | CSS, behind `markArriving` | Appears |
| An entry or row leaves (delete, restore, erase now, dismissing the Opened row) | Fades, then its gap closes; the cache drops it after. From the feed's ⋯ the request is sent first and the question closes as the server answers; focus goes to `#main` (the feed) or the status line (Recently deleted, which fades in) before the row turns inert. *Undo* brings the entry back with a rise-in (task 4.23) | quick, then base | in, then in-out | `leave()` (Web Animations API) | Removed at once |
| Photo dump filed | The count changes in place while filing. Then the sheet leaves, the toast arrives, and the filed entries on screen rise in together. The page doesn't jump; the first one filed takes focus only if it is on screen (task 4.20 review) | as above | as above | CSS | At once |
| Outlines turn into content | The content fades in, only when the outline was shown (after 300 ms); a quicker answer simply appears. Opacity only, so nothing moves or shifts. On the feed, Timeline, Eras, an Era, a week, You, Tags, Templates and Recently deleted (task 4.25) | quick | out | CSS, `useOutline` (`lib/useDelayed.ts`) | Swapped at once |
| *On this day* opens or closes | The list grows (grid rows 0fr to 1fr) as its rows fade in; the chevron turns. The list stays in the page, inert and hidden from screen readers while closed (the `opens-in-place` utility, task 4.22) | open base, close quick | out, in | CSS | At once |
| A hover (laptop) | A fill of `--surface` or `--raised` fades in, or an underline appears (§4 Controls); only colour changes | quick | out | CSS (`transition-colors`, `hover-row`) | At once |
| Photos reordered in capture's tray | Tiles slide to their places | base | in-out | dnd-kit, eased by the token | Tiles jump |
| Forward to another screen (feed to an entry, a week, an Era or a Loot Drop page; tab to tab) | The new screen fades in, rising 8 px; the old one goes at once. The bars and the side nav don't move. The screen's container is keyed by its path, so a change of only the query (the Timeline's tag) is not a new screen, and the first screen of a visit plays nothing. Fill-mode `backwards`, so nothing stays transformed and sticky and fixed children keep working. Nothing waits for it: a tap during it lands (task 4.27) | base | out | CSS on the route's container (`screen-rise`, chosen by `useScreenEntrance`) | No animation starts |
| Back | The screen fades in without the rise; ScrollRestoration has already put the reader back. React Router's POP: the browser's Back and Forward, and the back link when it goes back (§4 Shell) | quick | out | CSS (`screen-fade`) | No animation starts |
| The laptop's swipe arrows and arrow keys | The swipe glides to the next photo; a drag follows the finger | panel | out | Embla jumps, and a CSS transition on the track carries the photo, on only after a press. Embla's own glide is a spring: no `duration` settles within 300 ms without overshooting (task 4.19) | Jumps |
| A Loot Drop opens while the feed shows it | The sealed card fades out, laid over the entry and inert, and the entry fades in where it was; the Opened row rises in (task 4.28). The entry is often much taller than its 112 px card, so what follows doesn't drop: it slides from its old place to its new one while the entry is uncovered in step (`slideBelow.ts`, both `panel`, ease-out). That is only while some of the entry is on screen. An entry already open when the feed loads just shows. An entry that opens above what is being read moves nothing on screen: the leaving card is a new, absolutely placed element, because one that turns absolute switches scroll anchoring off | out quick, in panel | in, out | CSS (`animate-fade-out`, `entry-opens`); `play()` for the slide | Swapped at once |
| The first entry | The first-run block fades out and the entry rises in, like any save | quick, then base | in, then out | CSS | At once |
| The star's twinkle | As §5 | 3.2 s loop | in-out | CSS | Still |
| **A Loot Drop opening** (signature) | See below | 700 ms | see below | Motion (`LootDropOpening.tsx`) | See below |
| **Sealing** (signature) | See below | 600 ms | see below | Web Animations API (`playSealing` in `sealing.ts`) | See below |

**The signature moments** (built in task 4.28)
1. **A Loot Drop opening.** The first time the user sees an opened Loot Drop's page (while it is still in the Opened list, not yet marked seen, or when it opens on the page itself):
   - the light front travels the rest of the trail to *You* (400 ms, ease-in-out), placed along the curve by `lib/starPath.ts`. Nobody knows how far it had come when it was last seen, so it sets out from the star. When the Loot Drop opens on its own page, the light is already at *You* (it arrives on the opening day), so this step is left out and the rest starts at once: 300 ms in all;
   - *You* fills with `--accent` (150 ms, ease-out);
   - then the title and the words fade in, rising 8 px (250 ms from 450 ms, ease-out).

   It starts only after the server has returned the opened entry, plays once per Loot Drop, and a tap or a key skips to the end, and still does what it was meant to. The page is whole and live from the first frame. If the Opened list or the moment's code can't be read, the page shows without it. Reduced motion: the opened drawing at once, and the words fade in over 150 ms without moving.
2. **Sealing**, the first letter to future you and *Seal as Loot Drop* in the feed's ⋯ menu included. After *Seal it* the sheet or the panel leaves, while the feed keeps the new card unseen, then:
   - the new sealed card fades in at its fixed size (200 ms, ease-out);
   - its trail draws from the star toward *You* (400 ms from 150 ms, ease-in-out), and the light front rides it and settles at today's fraction. An entry sealed on the day it was written has its light still at the star, so only the trail draws.

   600 ms in all (the last part ends at 550 ms). The card shows only what D-10 allows: the memory date, the opening date and the countdown. Reduced motion: the card is there, already drawn, with at most a 150 ms fade.

The light's 400 ms is `TRAVEL` in `src/lib/play.ts`, twice `base`, and the words' start is `moment` less `panel`: no token of their own, because nothing else may last that long.

Both animate the approved drawing (§5) without changing its geometry: no new shape, no padlock, no capsule (D-39). The first entry is not a signature moment: it rises in like any save, and sealing the first letter comes right after it.

**Reduced motion** (`prefers-reduced-motion: reduce`)
- Nothing moves: no slide, rise, scale, glide or smooth scroll. Most things switch at once; only the two signature moments keep a 150 ms opacity fade for their words. Focus and announcements are the same either way.
- The rule at the end of `index.css` cuts every CSS animation and transition to 0.01 ms, the `::view-transition-*` pseudo-elements included, so a later view transition can't escape it. Motion started from JavaScript asks `prefersReducedMotion()` (`src/lib/motion.ts`, with `useReducedMotion()`) and lives in two places only. `src/lib/play.ts` has `play()` (under reduced motion it plays nothing, or, for the signature moments' words only, the opacity frames over `quick` at most) and `leave()` (it commits at once). The Loot Drop opening sits under `<MotionConfig reducedMotion="user">`, which stops Motion's transforms, and asks for itself as well, because a light drawn along a path isn't a transform to Motion. The swipe's glide is a CSS transition, so the rule covers it.

**Which tool**

| Tool | Used for | Why |
|---|---|---|
| CSS: tokens, keyframes, transitions | Every quiet moment | 0 KB. `opacity` and `transform` run off the main thread. Radix keeps closing content mounted until its exit animation ends, and Vaul and Sonner can be retimed from CSS. The reduced-motion rule covers it all |
| Web Animations API (`element.animate`, through `play()` in `src/lib/play.ts`) | Sealing, `leave()`, and what slides when a Loot Drop opens in the feed | 0 KB. It can start after data arrives, with a distance measured then, in the feed, where Motion can't go |
| View Transitions API | Nothing for now | A document view transition makes the page ignore input while it runs, which breaks the budget. React's `<ViewTransition>` animates only Transition updates, not data from the query cache. Support beyond Chromium wasn't checked. The reduced-motion rule already covers it if a later task adds one |
| Motion (`motion/react` 14.14, D-13) | The Loot Drop opening, and nothing else | A sequence of overlapping steps on one clock, one of them a path worked out frame by frame, that one call finishes. It is 36 KB gzip (`LazyMotion` with `m` and `domMin`), so it is in a chunk of its own that loads when there is an opening to play, or ahead of one, for a sealed page on its opening day |

## 8. Accessibility

- Contrast as in §1. Focus is a 2 px `--accent` outline 2 px outside the element (inside a radio's ring).
- Every tap target is 44 × 44 px or more; chips get a 44 px hit area.
- The moon has a label ("Waning gibbous moon"); the drawing on a Loot Drop page is an image with a sentence ("A star whose light set out on Sunday 25 October 2026. It has travelled 3 days of 365."); the sealed card's link says everything the card shows.
- Dialogs and sheets trap focus and close with Escape; the Write menu is a menu button.
- Check every screen with `node docs/design/explorations/tools/audit.mjs <url>` at 375 and 1440 px, in light and dark (`--dark`), by keyboard, and with reduced motion.

## 9. Words

PRD §3 words only: Journal, Timeline, Eras, You, Write, entries, weeks, *On this day*, Loot Drop, Opens, Written, *Reply to past you*, *Photo dump*, *Recently deleted*, "Eras inside this one". "Wednesday at dusk" is a greeting, not a label. No emoji.

## 10. Not settled here

- **A palette picker:** Dusk blue and Sunset rose (FEEDBACK.md) stay candidates for a later phase; nothing promises one.
