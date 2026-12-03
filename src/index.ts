/**
 * Public API of the penguin-exe engine.
 *
 * Works on any page: the demo site imports it directly, and the main-challenge
 * app can load the library build (dist-lib/penguin-exe.iife.js exposes
 * window.PenguinExe) or import the ES build.
 *
 *   PenguinExe.start();            // whole page
 *   PenguinExe.start({ root });    // only elements inside `root` form the level
 *   PenguinExe.stop();
 *
 * Events on `document`: penguin-exe:start, penguin-exe:stop,
 * penguin-exe:state (detail: 'running' | 'paused' | 'won').
 * On-screen text is in French.
 */
import { GameLoop } from './core/loop';
import { Input } from './core/input';
import { Game, type GameState } from './game/game';
import { Layer, UI_HOST_ID } from './ui/layer';
import { isEditableTarget } from './core/input';

export type { GameState };

export interface StartOptions {
  /** Element whose descendants form the level. Defaults to document.body. */
  root?: Element;
}

interface Session {
  layer: Layer;
  input: Input;
  loop: GameLoop;
  game: Game;
}

let session: Session | null = null;

export function isRunning(): boolean {
  return session !== null;
}

export function getState(): GameState | null {
  return session?.game.state ?? null;
}

export function isPaused(): boolean {
  return getState() === 'paused';
}

export function start(options: StartOptions = {}): void {
  if (session) return;

  // A focused button (e.g. the one that started the game) would be pressed
  // again by Enter/Space: give the focus back to the page.
  const active = document.activeElement;
  if (active instanceof HTMLElement && active !== document.body && !isEditableTarget(active)) active.blur();

  const layer = new Layer();
  // Keys on the game's own buttons (panels) stay native.
  const input = new Input((t) => {
    if (!(t instanceof Element) || t.localName !== 'button') return false;
    const root = t.getRootNode();
    return root instanceof ShadowRoot && root.host.id === UI_HOST_ID;
  });
  const game = new Game(layer, input, {
    root: options.root ?? document.body,
    onQuit: () => queueMicrotask(stop),
  });
  const loop = new GameLoop({
    update: (dt) => {
      game.update(dt);
      input.endStep();
    },
    render: (alpha) => game.render(alpha),
  });

  session = { layer, input, loop, game };
  // Dev server only (removed from production builds): lets browser checks
  // inspect the game, e.g. window.__penguinExe.game.
  if (import.meta.env.DEV) (window as unknown as { __penguinExe?: Session }).__penguinExe = session;
  input.attach();
  loop.start();
  document.dispatchEvent(new CustomEvent('penguin-exe:start'));
}

export function stop(): void {
  if (!session) return;
  session.loop.stop();
  session.input.detach();
  session.game.destroy();
  session.layer.destroy();
  session = null;
  if (import.meta.env.DEV) delete (window as unknown as { __penguinExe?: Session }).__penguinExe;
  document.dispatchEvent(new CustomEvent('penguin-exe:stop'));
}

export function toggle(options?: StartOptions): void {
  if (session) stop();
  else start(options);
}
