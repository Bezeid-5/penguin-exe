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
 * Phase 2 status: foundation only (layer, loop, input). Gameplay comes in Phase 3.
 */
import { GameLoop } from './core/loop';
import { Input } from './core/input';
import { Layer } from './ui/layer';

export interface StartOptions {
  /** Element whose descendants form the level. Defaults to document.body. */
  root?: Element;
}

interface Session {
  root: Element;
  layer: Layer;
  input: Input;
  loop: GameLoop;
}

let session: Session | null = null;

export function isRunning(): boolean {
  return session !== null;
}

export function start(options: StartOptions = {}): void {
  if (session) return;

  const root = options.root ?? document.body;
  const layer = new Layer();
  const input = new Input();
  const loop = new GameLoop({
    update: () => {
      // Phase 2: Esc leaves the game. Real pause menu comes later.
      if (input.wasPressed('pause')) {
        queueMicrotask(stop);
      }
      input.endStep();
    },
    render: () => {},
  });

  layer.hud.innerHTML = '<span>🐧 <strong>penguin-exe</strong></span><span>Esc: quit</span>';

  input.attach();
  loop.start();
  session = { root, layer, input, loop };
  document.dispatchEvent(new CustomEvent('penguin-exe:start'));
}

export function stop(): void {
  if (!session) return;
  session.loop.stop();
  session.input.detach();
  session.layer.destroy();
  session = null;
  document.dispatchEvent(new CustomEvent('penguin-exe:stop'));
}

export function toggle(options?: StartOptions): void {
  if (session) stop();
  else start(options);
}
