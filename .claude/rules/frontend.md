---
paths:
  - "frontend/**"
---

# Frontend rules (React 19, Vite, TypeScript)

## Structure
- `src/api/`:
  - `schema.d.ts` is **generated** by `npm run gen:api`. Never hand-edit it, and never hand-write API types.
  - `client.ts` is the `openapi-fetch` client.
  - `queryKeys.ts` is the query-key factory.
- `src/features/<feature>/` holds pages and feature components: `feed`, `week`, `timeline`, `entry`, `music`, `eras`, `templates`, `tags`, `settings`.
- `src/components/` holds shared UI primitives; `src/lib/` holds pure helpers (`time.ts`); `src/stores/` holds Zustand stores.

## Data
- **Server data:** TanStack Query owns all of it. Use hooks such as `useFeed`, `useEntry` and `useCreateEntry`; components never call `fetch` directly.
- **UI state:** Zustand holds only UI state (open modal, draft text, selected era). Never copy server data into Zustand.
- **Cache timing:** presigned media URLs expire after 60 minutes. Keep `staleTime` at 30 minutes or less and refetch on window focus. The feed's refetch keeps an unchanged photo's URLs for at most 15 minutes after they arrived (`keepSignedUrls` in `src/api/signedUrls.ts`, task 4.24 review), so an entry nothing changed in keeps its identity and its memoised `FeedEntry` isn't drawn again.
- **After mutations:** invalidate the affected keys (feed, the week, the entry) instead of patching caches by hand, unless the update is optimistic on purpose.
- **Errors:** API errors are `ProblemDetail`. Every query and mutation function ends with `unwrap()` from `src/api/problem.ts`, which throws an `ApiProblem` (`kind`, `status`, `fieldErrors`); never parse an error body anywhere else. Show `fieldErrors` on their form fields, and `problemMessage(error)` otherwise (it has the friendly message for `409 entry-sealed`).
- **Dev user:** send `X-Dev-User-Id` only when `import.meta.env.DEV`.

## Time
- All formatting and "today" go through `src/lib/time.ts`, using the user's timezone from `GET /users/me` with `@date-fns/tz`.
- Never use `toLocaleString()` without a zone, and never use the browser's zone as a stand-in.
- Memory-date pickers default to today in the user's zone and never allow future dates or dates before 1900 (D-09).

## Editor and content
- TipTap with StarterKit and Link only. Link protocols are limited to `http`, `https` and `mailto`. Extensions must match the backend allow-list (TECH_STACK §2, D-05).
- Read-only captions are rendered from `contentJson` (TipTap's static renderer or a small JSON→React renderer). Never `dangerouslySetInnerHTML`.
- A template is a TipTap document written in capture's editor (`useEntryEditor`), and its headings are its prompts (task 4.29, D-06). Choosing one inserts its content as written above any text already written (`insertTemplate` in `lib/templateDoc.ts`, D-23). On save, remove template headings the user left empty (D-06).

## Capture and media
- **Order:** `POST /entries` with `id: crypto.randomUUID()` → upload each file (two at a time; photos were prepared when picked, in our own worker, task 4.24) → `PUT …/media/order` → optional seal (after a confirmation dialog that repeats the date).
- **Capture behaviour (D-23):** save stays disabled for an empty entry; one draft is kept in local storage until save or discard; failed uploads stay with *retry* or *remove*; a backdated save shows a toast linking to its week.
- **Diary pages:** the user can mark a photo as a diary page; upload it with `purpose = PAGE_SCAN` (D-20).
- **File input:** `accept="image/jpeg,image/png,image/webp,audio/webm,audio/mp4,audio/mpeg"`. Check size and count client-side as well (25 MB, 20 files).
- **Photo dates:** read a photo's own date (EXIF) before compressing it, because compression drops it. Offer it as the memory date, and group a photo dump by it (D-34).
- **Soundtracks:** show a placeholder until it's tapped, then load Spotify's embed. Search goes through `POST /music/search`, never straight to Spotify (D-35).
- **Voice notes:** `MediaRecorder` with the first supported of `audio/webm;codecs=opus` and `audio/mp4`.

## Styling and accessibility
- One design system (D-40): its tokens, limits and after-every-fix check are in `design.md`, which loads with this file. Tokens only; no hex value, font name or one-off size in a component.
- Tailwind v4 uses a CSS-first config (`@theme` in `src/index.css`); there is no `tailwind.config.js`.
- Motion follows D-44 and DESIGN.md §7: quiet moments are CSS with the duration and easing tokens, and anything started from JavaScript goes through `play()` or `leave()` in `src/lib/play.ts` (task 4.28; the tokens and `prefersReducedMotion()` are in `src/lib/motion.ts`, from task 4.19). Motion (`motion/react`) builds the Loot Drop opening only (`src/features/lootdrop/LootDropOpening.tsx`); import it only in a lazily loaded module, never one the feed or the shell loads at start, and under `<MotionConfig reducedMotion="user">`.
- Honour `prefers-reduced-motion`: nothing moves (at most a quick fade), through the rule in `index.css` and `prefersReducedMotion()` where JavaScript starts the motion, never a one-off check in a component.
- Every interactive element is reachable by keyboard and has an accessible name. The carousel works with arrow keys. Contrast meets WCAG AA.

## Testing
- Vitest + React Testing Library + MSW for components and hooks. Plain Vitest for `lib/`.
- Playwright for the smoke flows from task 4.17 onwards: a flow's spec is named after its flow ID in `docs/USER_FLOWS.md` (`f03-...`). A cross-cutting browser check is named after what it checks, such as `motion.spec.ts` (task 4.19, D-44).
- Run `npm test && npm run lint && npm run typecheck` before saying a task is done.
