# penguin-exe: design notes

This file records the approved design (Phase 1) and the amendments added
before Phase 2. Items marked _planned_ are not implemented yet.

## Official brief

Nuit de l'Info 2026 challenge **"Le pingouin prend la page !"**, by Kernel
Panic Systems (ESIEA Paris). Published requirements:

- Tell a story for "our penguin" through a game or mini-game.
- The game must sit **inside the HTML page of the main challenge**.
- The page's own HTML elements (`div`, `p`, `ul`, `form`, `button`, `span`…)
  are repurposed as gameplay (ladder, wall, platform, weapon…).

Deliverables, judging criteria and prizes were published only after the start
of the night (3 Dec 2026, 16:39). They are not reflected here yet.

## Concept

penguin-exe is a runaway process: a penguin loose in the website, turning the
page into its iceberg. The player collects the fish hidden in the text, then
plants a flag on the main heading. Every element the penguin lands on freezes;
the HUD shows the share of the page taken over.

The game is opt-in (button or `P`). With the game off, the host page behaves
exactly as before.

## Amendments (approved before Phase 2)

1. **No host DOM mutation by default.** Fish, debris and peck effects are drawn
   in the game's shadow layer, positioned from `Range.getClientRects()`. Real
   DOM changes (wrapping words, removing text) happen only on the demo page or
   on elements marked `data-penguin`. The host app may be React/Next, and
   foreign nodes inside its trees would break hydration or be wiped on
   re-render. The freeze effect will also be drawn in the layer (an overlay
   over the element's rect) rather than added as a class on host elements.
2. **Typed bridges use a game-owned `<input>`** inside the shadow layer, never
   one of the host's inputs.
3. **`position: fixed` and `position: sticky` elements are not colliders**
   (including their descendants). Their position depends on scroll, so
   document-space collision would be wrong. They may later be handled in
   viewport coordinates if a mechanic needs them.
4. **Penguin size follows the page's text.** _Planned (Phase 3):_ measure the
   computed `line-height` of the text blocks in the level and take the median
   `L`. The penguin is `1.5 × L` tall, clamped to `[24 px, 64 px]`. With a
   typical 16–18 px font and `line-height: 1.5`, that gives about 36–40 px.
   Why: each rendered line of text is a platform, so the line spacing is the
   step height of the level. At `1.5 × L` the penguin is clearly bigger than
   one line, fits between headings, and its jump (tuned in multiples of `L`)
   can climb a few lines at once. Jump height and speed scale with the same
   unit so the level feels the same on any page.
5. **No key capture while typing.** Game keys are ignored when focus is in an
   `input`, `textarea`, `select` or `contenteditable` element, including inside
   shadow roots (`event.composedPath()[0]`). _Implemented:_ `src/core/input.ts`.
6. **Early integration test.** Right after 16:39, load the library build into
   the main-challenge app and check: it starts and stops, it does not break the
   app, keys do not leak into its forms, and the layer stays above its UI.
   This is repeated after each phase, not only in Phase 6.

## Other decisions

- On-screen text is in French. Code and docs are in English.
- Controls: `←/→` or `A/D` move, `Espace`/`↑`/`W` jump (hold for higher),
  `↓`/`S` drop through a line, `↑`/`↓` climb a ladder (`Espace` jumps off),
  `E` take a portal, `X` X-ray, `Échap` pause/resume, `R` restart,
  `P` start/stop (demo page).
- The HUD sits bottom-left and lets clicks through (`pointer-events: none`):
  a browser check showed that a top-right HUD covered the host's header button.
  On screens under 600 px the key hints are hidden.
- Two layer hosts (found in a browser check: ice was drawn over the sticky
  header). The world host has `z-index: 0`: above page content, under the
  host's own sticky/fixed UI. The HUD/overlay host has the maximum z-index.
- **The climb:** the penguin starts above the lowest element of the page
  (footer, last block) and must climb up to the goal.
- **Ice ledges** (`src/world/reach.ts`) are a last-resort fallback: every
  platform below the goal must have a higher platform within 80 % of the jump
  height and 2.5 H sideways, or a ladder. Where there is none (tall image, big
  margin), the fewest ledges needed are drawn between the stuck platform and
  the nearest higher one. Their count is logged in the console
  (`[penguin-exe] N ice ledge(s) added…`) and set on the layer host
  (`data-ledges`). The demo page is laid out to need none (checked at 1280,
  768 and 390 px wide). Measured: H = 41 px, full jump 140 px, ledges assume
  118 px.
- Text hidden by the browser but still laid out (closed `<details>`,
  `content-visibility: hidden`) is skipped with `checkVisibility()`.
- When the page width changes (the text reflows), the penguin goes back to the
  start point; fish and score are kept.
- On the dev server only, `window.__penguinExe` exposes the running session
  for browser checks. It is removed from production builds.
- Every phase ends with `npm run check` (typecheck + unit tests), both
  builds, and a browser check of the demo page. Browser checks are done
  manually or with an MCP browser tool; they are not part of the repository.

## Phase 3 (MVP): implemented

- Penguin (inline SVG, idle/walk/jump/fall poses), size from line-height.
- Physics: acceleration, friction, gravity, variable jump height, coyote
  time, jump buffer, one-way platforms, drop-through, solid blocks.
- Level from the DOM: each text line is a platform; form controls and
  images are solid; boxes with a background or border give a platform on
  their top edge; fixed/sticky elements are skipped.
- Fish on words (8, spread top to bottom), drawn in the layer.
- Freeze: elements landed on get a frost cap; frozen elements are slippery;
  the HUD shows the share of the page frozen.
- Goal: all fish, then land on the `<h1>` (or `[data-penguin="goal"]`); the
  flag turns active once every fish is found. Win panel with time and
  takeover, `R` to replay.
- Camera: the page scrolls to keep the penguin in a band of the viewport.
- Layout changes (resize, DOM changes, fonts) trigger a debounced rescan.
- Supported `data-penguin` values: `ignore`, `solid`, `goal` (Phase 4 adds
  `ladder`).

## Phase 4 (core mechanics): implemented so far

- **X-ray (`X`)**: outlines every element that plays a part, with its tag and
  role (`<p> plateforme`, `<button> bloc`, `<ul> échelle`,
  `<a> portail → #id`, `<h1> objectif`, `<p> départ`, ice ledges), and draws
  the actual collision shapes. Works while playing and while paused.
- **Ladders**: `<ul>`/`<ol>` with 2+ items, or `[data-penguin="ladder"]`.
  The ladder is the list's marker column (its `padding-left`, at least
  0.9 H wide); each item is a rung. `↑` grabs it (also mid-air), `↑`/`↓`
  climb, `←/→` shuffle, `Espace` jumps off. While climbing, text lines do not
  block. A climbed list counts as frozen. Ladders also count as a way up for
  the ice-ledge check.
- **Portals**: `<a href="#id">` whose target is visible and inside the level
  (not in a sticky/fixed/ignored part). Standing on the link shows
  "E : portail → #id"; `E` teleports the penguin above the highest platform
  inside the target. The link is never clicked. A used portal counts as frozen.
- Peck: done (see below). _Postponed:_ typed bridges, switches.

## Game UI (redesign before Phase 4 commit)

- **Look: stickers on the page.** Everything the game adds is flat, with a
  thick ink outline (`#14213d`) and a hard offset shadow, so it reads as a
  layer on top of any site, light or dark. Accent: mint (`#6ee7b7`, the
  penguin's scarf); fish orange, ice blue, portal violet.
- **Font:** Bricolage Grotesque (SIL OFL 1.1), bundled by the demo through
  `@fontsource-variable/bricolage-grotesque`, never loaded from a CDN. The
  library build does not ship it: on a host page without it, the game UI uses
  the system font.
- **Start screen** with the 3 steps of the goal and the controls; `Entrée`
  plays. **Pause** (`Échap`) and **help** (`H`) panels; **win** panel with
  time, fish and frozen share. Panel buttons work with mouse and Tab + Entrée.
- **HUD dock** (bottom centre, click-through): one icon per fish, the current
  objective, frozen-page bar, time. It fades when the penguin is behind it.
- **Toasts** above the dock for events and first-time tips (ladder, portal).
- **Compass:** an arrow at the screen edge toward the nearest fish, then the
  flag, when off screen.
- Particles: snow on hard landings, sparkles on fish, a ring on portals; off
  with reduced motion.
- **Fix:** starting with the page's button focused, `Entrée` pressed it again
  and quit the game. The engine now takes focus off that button on start.
- The start point keeps 96 px free under it for the dock.

## Robustness and integration (before peck)

- **Robustness:** the engine was tested on a magazine page not made for the
  game (full-width hero image, card grid, big gaps, fixed navbar, long
  article): goal and 8 fish reachable at 1280, 768 and 390 px, 60 fps, with
  7, 7 and 10 ice ledges (91, 94 and 130 colliders) once wall jumps and the
  wing flap were added (26, 25 and 24 ledges before).
- **Media rule:** `img`, `video`,
  `canvas`, `iframe`, `svg`, `object`, `embed` are solid only if at most 4
  text lines tall and with no text over them. Otherwise (hero image, card
  photo) they are backdrops: a one-way platform on their top edge. Before
  this, the hero's title was inside a solid block and the goal was
  unreachable. `data-penguin="solid"` still forces a solid.
- **`root` option:** the floor is now the bottom of `root` (it was the page
  bottom, so ledges were added outside the level).
- **Ledges avoid content:** a ledge moves sideways off text, solids and
  `data-penguin="ignore"` blocks when a spot within jump reach is free; if
  none is free, it stays (reachability first).
- **System font:** the integration test loads no web font;
  the game UI renders in the system font (Segoe UI on Windows) with no layout
  break.
- `@fontsource-variable/bricolage-grotesque` is a devDependency: only the
  demo page imports it. The engine has no runtime dependency.
- **Integration test:** the exact README snippet, on a host page with a fixed
  header and a `data-penguin="ignore"` block, loading
  `dist-lib/penguin-exe.iife.js`: starts with `root: main`, nothing outside
  `main` in the level, `stop()` removes both layers.

## Peck (`F`)

- `F` pecks the word in front of the beak, else the word under the feet.
  Visual only (amendment 1): a cracked-ice mark is drawn over the word in the
  game layer from `Range.getClientRects()`; the page's text and DOM do not
  change (checked by comparing `body.innerHTML` before and after).
- Pecking the same word again deepens the crack (3 levels). At most 60 marks;
  they follow their word after a reflow, disappear if the word is gone, and
  are cleared on restart.
- **Key conflict with portals:** peck has its own key, `F`. `E` stays the
  portal key only, so standing on a link, `E` always takes the portal and `F`
  always pecks; one key never does two things.
- Words are found with `caretPositionFromPoint` (or `caretRangeFromPoint`);
  the game's layers are click-through, so they are not hit. Only text nodes
  that are part of the level can be pecked.

## Fewer ledges, header inset, fish spacing

- **Wing flap:** one small second jump in the air (+1.4 H in theory), refilled
  on landing, on a ladder and by a wall jump. Measured (fixed-step
  simulation): jump 3.43 H, jump + flap 4.72 H.
- **Wall jump:** the sides of blocks (role box or solid, media backdrops too)
  at least 1.5 H tall, with room outside them, are walls. In the air, holding
  toward one clings to it (slow slide, 3 H/s); a card or image side, which
  does not block sideways, stops the penguin when it is held toward. Jump
  off: 0.85 of the jump speed, pushed 3.5 H/s away; holding back toward the
  wall lets the penguin climb the same side. Measured: 19 wall jumps up a
  column of cards, 20 H.
- **Reach model** (`src/world/reach.ts`): a graph of platforms. Moves: up by
  at most `maxUp` = (jump + flap) × 0.8 = 4.0 H, across or down by at most
  2.5 H sideways, and along ladders and walls. Ledges repair the platforms
  that cannot reach the goal, cheapest repair first (fewest ledges), and the
  graph is recomputed after each repair, so a whole row of cards shares one
  chain. The in-browser check uses the same moves, from the start point,
  with solids blocking jumps.
- The demo page needs 0 ledges at 1280, 768 and 390 px. Where cards fill
  the width (390 px), there is no room beside them for a wall jump.
- **Stable scan:** the page size used to be read with the game's own
  drawings in it (a fish flying in from the side widened the page by up to
  300 px), so walls along the right edge came and went between scans. The
  world layer is now shrunk to nothing while the page is measured, then
  sized to the page and clipped (`overflow: clip`): the game never widens
  the host page. A rescan also runs when an image, iframe or video of the
  page finishes loading (`load` / `loadeddata` listened to in the capture
  phase), when web fonts load (`document.fonts.ready`, then `loadingdone`),
  and when `body` changes size. Checked with images delayed 2.5 s: same
  walls, ledges and colliders before and after they load, and as with a
  fast load, at 1280, 768 and 390 px.
- **Top inset:** the bottom of the page's fixed/sticky bars at the top of the
  viewport is measured every 15 frames by hit-testing the top edge (it also
  finds bars outside `root`). The camera band starts below it, the compass
  stays below it, and on a win the page scrolls so the flag clears it. When
  the penguin or the planted flag is under the bar and the page cannot
  scroll further up (title right under a fixed header), the world layer is
  drawn above the bar for that time, then goes back under it.
- **Fish spacing:** a fish only goes above a word if its spot covers no text
  line, block or other fish; in dense text that is the first line of a
  paragraph, a heading or a list item. After a reflow, a fish that would
  cover text moves to another free word. Checked: 0 overlaps over 256 fish
  (8 games × 4 page/width pairs).

## Touch, guide, story and sound

Spec: `docs/superpowers/specs/2026-12-03-jeu-tactile-guide-design.md`.

- **Three commands:** move, jump, act. Wing flap and wall jump are the jump
  button in the air; `E` (Action) takes a link's portal or pecks a word
  (`F` is gone). X-ray, help, restart and sound are in the pause menu; `X`,
  `R`, `H`, `M` stay as shortcuts.
- **Touch pad** (`src/core/touch.ts` logic, `src/ui/touchpad.ts` DOM): a
  stick that appears under the left thumb, a Jump button, and an Action
  button shown only when there is something to do. It feeds the same `Input`
  as the keyboard (`press` / `release`), one entry per finger, so fingers can
  be lifted in any order and a cancelled touch releases its actions. Shown on
  coarse pointers or at the first touch, hidden at the first game key. The
  camera keeps the penguin above the pad; the HUD and messages move to the
  top while it is shown.
- **Guide** (`src/ui/guide.ts`): four steps on the first game (move, jump,
  eat a fish, climb), each done by doing it, in a bubble next to the penguin;
  the control to use pulses on the pad. Tips once per game: first link,
  first list, first block side, stuck for 10 s. Skippable, replayable.
- **Story** (`src/ui/story.ts`): three intro cards (pingouin.exe escapes and
  lands at the bottom of the page), lines from the penguin at key moments,
  "Page conquise !" at the end with confetti and frost running down the page.
- **Sound** (`src/audio/sound.ts`): synthesized with Web Audio, no files.
  Starts after a gesture; silent and error-free without Web Audio; paused
  with the game and when the tab is hidden.
- **Look:** the penguin blinks, its scarf flutters, it hops after a fish;
  fish catch the light; the HUD counter swallows each fish. All off with
  reduced motion.
- **Fix:** the world layer sized in px could overflow the page by a fraction
  of a pixel and give it a horizontal scrollbar during play. It is now
  `100%` wide when the page is not wider than the viewport.

## Architecture

- `src/index.ts`: public API (`start`, `stop`, `toggle`, `isRunning`,
  `getState`, `isPaused`).
- `src/core/`: fixed-step loop, keyboard input.
- `src/game/game.ts`: one game session (rules, physics step, camera, win).
- `src/world/`: `scanner.ts` (DOM to colliders), `reach.ts` (ice ledges),
  `sizing.ts` (penguin size), `watcher.ts` (layout changes).
- `src/physics/collide.ts`: collision resolution (pure, unit-tested).
- `src/ui/`: `layer.ts`, `hud.ts`, `panels.ts`, `toasts.ts`, `compass.ts`,
  `fx.ts`, `sprites.ts`, `layer.css`.
- `src/mechanics/`: `fish.ts`, `freeze.ts`, `xray.ts`, `peck.ts`. Ladders and portals
  live in `game.ts` (they need the penguin's physics state).
- `src/entities/penguin.ts`, `src/ui/` (layer, HUD, sprites, styles).

Two builds: the demo site (`npm run build` → `dist/`) and the drop-in engine
(`npm run build:lib` → `dist-lib/penguin-exe.es.js`, `penguin-exe.iife.js`).

## Host page integration

```html
<script src="penguin-exe.iife.js"></script>
<button onclick="PenguinExe.toggle()">🐧</button>
```

Optional markup for the host team:
`data-penguin="ignore | solid | goal | ladder"`. _Planned:_ `hazard`.
