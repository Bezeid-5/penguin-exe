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

On the demo page, press `P` or click "Libérer le pingouin" to start.

| Key | Action |
|---|---|
| `←` `→` / `A` `D` | Move |
| `Espace` / `↑` / `W` | Jump (hold for a higher jump) |
| `↓` / `S` | Drop through a line of text |
| `↑` / `↓` on a list | Climb the list's ladder (`Espace` jumps off) |
| `E` on a link | Take the portal to the link's target |
| `X` | X-ray view: what each element became in the game |
| `H` | Help (controls), pauses the game |
| `Entrée` | Start, resume, play again |
| `Échap` | Pause / resume |
| `R` | Restart |
| `P` | Start / stop the game |

Goal: start at the bottom of the page, collect every fish hidden in the text,
then climb up to the main title to plant the flag. Keys are positional, so `WASD` is `ZQSD` on an AZERTY
keyboard. Touch controls are not available yet.

## License

[MIT](LICENSE)
