/**
 * Stress page bootstrap (dev only). No font import: the game UI must work
 * with the host's system font, as in the main-challenge app.
 *
 * ?root=<css selector>: only that element forms the level.
 */
import * as PenguinExe from '../src/index';

const params = new URLSearchParams(location.search);
const rootSelector = params.get('root');
const root = rootSelector ? (document.querySelector(rootSelector) ?? undefined) : undefined;

const button = document.querySelector<HTMLButtonElement>('#pxe-toggle');
const sync = (): void => {
  if (!button) return;
  button.setAttribute('aria-pressed', String(PenguinExe.isRunning()));
  button.textContent = PenguinExe.isRunning() ? 'Arrêter' : 'Jouer';
};
button?.addEventListener('click', () => PenguinExe.toggle({ root }));
document.addEventListener('penguin-exe:start', sync);
document.addEventListener('penguin-exe:stop', sync);
sync();
