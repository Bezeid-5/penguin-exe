/**
 * Demo site bootstrap. The demo page stands in for the main-challenge app,
 * whose subject is only revealed at the start of the night.
 */
import './styles/demo.css';
import * as PenguinExe from './index';
import { isEditableTarget, deepTarget } from './core/input';

const toggleButton = document.querySelector<HTMLButtonElement>('#pxe-toggle');

function syncButton(): void {
  if (!toggleButton) return;
  const running = PenguinExe.isRunning();
  toggleButton.setAttribute('aria-pressed', String(running));
  toggleButton.textContent = running ? '🐧 Rappeler le pingouin' : '🐧 Libérer le pingouin';
}

toggleButton?.addEventListener('click', () => PenguinExe.toggle());

// P toggles the game, except while typing in a field.
window.addEventListener('keydown', (event) => {
  if (event.code !== 'KeyP' || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  if (isEditableTarget(deepTarget(event))) return;
  PenguinExe.toggle();
});

document.addEventListener('penguin-exe:start', syncButton);
document.addEventListener('penguin-exe:stop', syncButton);
syncButton();
