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

## Architecture

- `src/index.ts`: public API (`start`, `stop`, `toggle`, `isRunning`).
- `src/core/`: fixed-step loop, keyboard input.
- `src/ui/layer.ts`: the shadow-DOM layer (`world` in document coordinates,
  `hud` in viewport coordinates). The host element is
  `#penguin-exe-root[data-penguin="ignore"]`.
- _Planned:_ `src/world/` (DOM scanner, colliders, observers), `src/physics/`,
  `src/entities/`, `src/mechanics/`.

Two builds: the demo site (`npm run build` → `dist/`) and the drop-in engine
(`npm run build:lib` → `dist-lib/penguin-exe.es.js`, `penguin-exe.iife.js`).

## Host page integration

```html
<script src="penguin-exe.iife.js"></script>
<button onclick="PenguinExe.toggle()">🐧</button>
```

Optional markup for the host team, _planned_:
`data-penguin="ignore | solid | ladder | goal | hazard"`.
