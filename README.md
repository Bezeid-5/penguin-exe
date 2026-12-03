# penguin-exe

A penguin takes over the web page: the page's own HTML elements become the
level. Project for the Nuit de l'Info 2026 challenge **"Le pingouin prend la
page !"**.

> **Status: Phase 2 (project setup).** The gameplay is not implemented yet.
> Right now the project contains the demo page, the game's rendering layer,
> the game loop and keyboard input. See [docs/DESIGN.md](docs/DESIGN.md) for
> the approved design. The full README comes with the final delivery.

## Requirements

- Node.js 22.12 or later
- npm

## Commands

```bash
npm install          # install dev dependencies
npm run dev          # start the demo site (Vite dev server)
npm run typecheck    # TypeScript checks
npm test             # unit tests (Vitest)
npm run build        # production build of the demo site -> dist/
npm run build:lib    # drop-in engine for another page -> dist-lib/
npm run preview      # serve the production build
```

On the demo page, press `P` or click "Libérer le pingouin" to start the game
layer, and `Esc` to leave it.
