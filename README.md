# penguin-exe

A penguin takes over the web page: the page's own HTML elements become the
level. Project for the Nuit de l'Info 2026 challenge **"Le pingouin prend la
page !"**.

> **Status: Phase 4 (core mechanics, in progress).** The penguin starts at the
> bottom of the page and climbs its text lines and elements up to the main
> title, collecting the fish hidden in the text and freezing what it lands on.
> Lists are ladders, same-page links are portals, and an X-ray view shows how
> the page became a level. See
> [docs/DESIGN.md](docs/DESIGN.md) for the design and what is implemented.
> The full README comes with the final delivery.

## Requirements

- Node.js 22.12 or later
- npm

## Commands

```bash
npm install          # install dev dependencies
npm run dev          # start the demo site (Vite dev server)
npm run typecheck    # TypeScript checks
npm test             # unit tests (Vitest)
npm run check        # typecheck + unit tests
npm run build        # production build of the demo site -> dist/
npm run build:lib    # drop-in engine for another page -> dist-lib/
npm run preview      # serve the production build
```

Browser checks are done manually (or with an MCP browser tool) on the
running dev server. They are not part of the repository.

`npm run dev` also serves a stress page at `/dev/stress.html`: a magazine
layout that was NOT designed for the game (full-width hero image, card grid,
big gaps, fixed navbar, long article). It is never changed to suit the game.
It is part of neither build. Add `?root=<selector>` to the URL to test the
`root` option, e.g. `/dev/stress.html?root=%23article`.

On the demo page, press `P` or click "Libérer le pingouin" to start.

| Key | Action |
|---|---|
| `←` `→` / `A` `D` | Move |
| `Espace` / `↑` / `W` | Jump (hold for a higher jump) |
| `Espace` in the air | Wing flap: a small second jump, once per jump |
| `Espace` against a block's side | Wall jump (hold toward the side to cling and slide) |
| `↓` / `S` | Drop through a line of text |
| `↑` / `↓` on a list | Climb the list's ladder (`Espace` jumps off) |
| `E` on a link | Take the portal to the link's target |
| `F` | Peck the word in front of the beak (or under the feet) |
| `X` | X-ray view: what each element became in the game |
| `H` | Help (controls), pauses the game |
| `Entrée` | Start, resume, play again |
| `Échap` | Pause / resume |
| `R` | Restart |
| `P` | Start / stop the game (demo page only; on another page, use `toggle()`) |

Goal: start at the bottom of the page, collect every fish hidden in the text,
then climb up to the main title to plant the flag. Keys are positional, so `WASD` is `ZQSD` on an AZERTY
keyboard. Touch controls are not available yet.

## Integration in another page

Build the engine once:

```bash
npm run build:lib    # -> dist-lib/penguin-exe.iife.js and dist-lib/penguin-exe.es.js
```

Copy `dist-lib/penguin-exe.iife.js` into the app's public folder, then add
this before `</body>`. It starts the game on load, with only the elements
inside `<main>` as the level:

```html
<script src="/penguin-exe.iife.js" defer></script>
<script>
  window.addEventListener('DOMContentLoaded', () => {
    PenguinExe.start({ root: document.querySelector('main') });
  });
</script>
```

To start it from a button instead:

```html
<button type="button" onclick="PenguinExe.toggle({ root: document.querySelector('main') })">
  Libérer le pingouin
</button>
```

With a bundler (React, Next, Vite), copy `dist-lib/penguin-exe.es.js` into
the app and start the game in the browser only, for example in a React
effect:

```js
import { start, stop } from './penguin-exe.es.js';

useEffect(() => {
  start({ root: document.querySelector('main') });
  return () => stop();
}, []);
```

- The file is self-contained: no dependency, no request, CSS included.
- The game never changes the page's DOM: it draws in two shadow-DOM layers
  added to `<body>` (`#penguin-exe-root`, `#penguin-exe-ui`) and removes them
  on `stop()`.
- The UI uses the font Bricolage Grotesque if the page loads it, otherwise
  the system font.
- `root` (optional, default `document.body`): only elements inside it form
  the level; the floor is the bottom of `root`.
- API on `window.PenguinExe` (or the ES module): `start(options)`, `stop()`,
  `toggle(options)`, `isRunning()`, `getState()` (`'intro' | 'running' |
  'paused' | 'won' | null`), `isPaused()`.
- Events on `document`: `penguin-exe:start`, `penguin-exe:stop`,
  `penguin-exe:state` (`event.detail` is the new state).

### `data-penguin` attributes

Optional. Without them, the game reads the page on its own. Each one is
tested on the stress page (`npm run dev`, then `/dev/stress.html`).

| Attribute | Effect |
|---|---|
| `data-penguin="ignore"` | The element and its content are not part of the level (ads, banners, widgets). |
| `data-penguin="solid"` | The whole box is a solid block, even without a border or background. |
| `data-penguin="ladder"` | The element is a ladder (lists `<ul>`/`<ol>` with 2+ items already are). |
| `data-penguin="goal"` | The flag goes on this element instead of the first `<h1>`. |

Without any attribute:

- elements in `position: fixed` or `sticky` (headers, menus) are never part
  of the level;
- images taller than 4 lines of text, or with text over them (a hero image),
  are backdrops: the penguin stands on their top edge and passes through
  them from below;
- the sides of blocks (cards, boxes with a background or border, images,
  controls) at least 1.5 penguin-heights tall are walls for wall jumps;
- fixed or sticky bars at the top of the screen are measured: the camera
  keeps the penguin below them, and when the penguin or the flag is under
  one and the page cannot scroll further up, they are drawn over it;
- where the page has no way up (big margins, tall images), the game adds ice
  ledges and logs how many in the console.

## License

[MIT](LICENSE)
