# penguin-exe

A penguin takes over the web page: the page's own HTML elements become the
level. Project for the Nuit de l'Info 2026 challenge **"Le pingouin prend la
page !"**.

> **Status: Phase 3 (playable MVP).** The penguin moves and jumps on the
> page's text lines and elements, collects the fish hidden in the text, freezes
> what it lands on, and wins by planting the flag on the main title. See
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
| `Échap` | Pause / resume |
| `R` | Restart |
| `P` | Start / stop the game |

Goal: collect every fish hidden in the text, then land on the main title to
plant the flag. Keys are positional, so `WASD` is `ZQSD` on an AZERTY
keyboard. Touch controls are not available yet.

## License

[MIT](LICENSE)
