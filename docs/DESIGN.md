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
  `↓`/`S` drop through a line, `Échap` pause/resume, `R` restart,
  `P` start/stop (demo page).
- The HUD sits bottom-left and lets clicks through (`pointer-events: none`):
  a browser check showed that a top-right HUD covered the host's header button.
  On screens under 600 px the key hints are hidden.
- Two layer hosts (found in a browser check: ice was drawn over the sticky
  header). The world host has `z-index: 0`: above page content, under the
  host's own sticky/fixed UI. The HUD/overlay host has the maximum z-index.
- **Ice ledges** (`src/world/reach.ts`): every platform below the goal must
  have a higher platform within 80 % of the jump height and 2.5 H sideways.
  Where there is none (tall image, big margin), the game draws an ice ledge.
  Measured in the browser: H = 41 px, full jump 140 px, ledges assume 118 px.
- When the page width changes (the text reflows), the penguin respawns above
  the goal; fish and score are kept.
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
- Supported `data-penguin` values: `ignore`, `solid`, `goal`.

## Architecture

- `src/index.ts`: public API (`start`, `stop`, `toggle`, `isRunning`,
  `getState`, `isPaused`).
- `src/core/`: fixed-step loop, keyboard input.
- `src/game/game.ts`: one game session (rules, physics step, camera, win).
- `src/world/`: `scanner.ts` (DOM to colliders), `reach.ts` (ice ledges),
  `sizing.ts` (penguin size), `watcher.ts` (layout changes).
- `src/physics/collide.ts`: collision resolution (pure, unit-tested).
- `src/mechanics/`: `fish.ts`, `freeze.ts`.
- `src/entities/penguin.ts`, `src/ui/` (layer, HUD, sprites, styles).

Two builds: the demo site (`npm run build` → `dist/`) and the drop-in engine
(`npm run build:lib` → `dist-lib/penguin-exe.es.js`, `penguin-exe.iife.js`).

## Host page integration

```html
<script src="penguin-exe.iife.js"></script>
<button onclick="PenguinExe.toggle()">🐧</button>
```

Optional markup for the host team: `data-penguin="ignore | solid | goal"`.
_Planned:_ `ladder`, `hazard`.
