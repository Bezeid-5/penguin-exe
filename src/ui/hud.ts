import { FISH_SVG } from './sprites';

/**
 * Heads-up display (French): a dock with the fish found, the current
 * objective, how much of the page is conquered (frozen), the time, and two
 * buttons: pause and sound. On narrow screens it shows "fish 3/8", the time
 * and the buttons only. With the touch pad on screen, it moves to the top
 * (below the page's fixed header) so the thumbs never cover it.
 */
export interface HudValues {
  fish: number;
  fishTotal: number;
  takeover: number;
  seconds: number;
  objective: string;
  muted: boolean;
}

export interface HudActions {
  onPause: () => void;
  onSound: () => void;
}

export function formatTime(seconds: number): string {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function takeoverLabel(percent: number): string {
  return `Page conquise ${percent} %`;
}

const PAUSE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/></svg>`;
const SOUND_ON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
const SOUND_OFF = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

export class Hud {
  private readonly dock: HTMLElement;
  private readonly fishRow: HTMLElement;
  private readonly fishCount: HTMLElement;
  private readonly objective: HTMLElement;
  private readonly frost: HTMLElement;
  private readonly frostFill: HTMLElement;
  private readonly frostText: HTMLElement;
  private readonly time: HTMLElement;
  private readonly soundBtn: HTMLButtonElement;
  private fishTotal = -1;
  private last = '';
  private rect: DOMRect | null = null;

  constructor(container: HTMLElement, actions: HudActions) {
    container.replaceChildren();
    this.dock = el('div', 'dock');

    this.fishRow = el('div', 'fish-row');
    this.fishCount = el('div', 'fish-count');
    this.objective = el('div', 'objective');

    this.frost = el('div', 'frost');
    const bar = el('span', 'frost-bar');
    this.frostFill = el('i', '');
    bar.append(this.frostFill);
    this.frostText = el('span', 'frost-text');
    this.frost.append(el('span', 'frost-icon', '❄'), bar, this.frostText);

    this.time = el('div', 'time');
    this.time.title = 'Temps';

    const pause = iconButton('hud-btn', 'Pause', PAUSE_ICON, actions.onPause);
    this.soundBtn = iconButton('hud-btn', 'Couper le son', SOUND_ON, actions.onSound);
    const buttons = el('div', 'hud-buttons');
    buttons.append(this.soundBtn, pause);

    this.dock.append(this.fishRow, this.fishCount, this.objective, this.frost, this.time, buttons);
    container.append(this.dock);
  }

  update(v: HudValues): void {
    const key = `${v.fish}/${v.fishTotal}|${v.takeover}|${Math.floor(v.seconds)}|${v.objective}|${v.muted}`;
    if (key === this.last) return;
    this.last = key;

    if (v.fishTotal !== this.fishTotal) {
      this.fishTotal = v.fishTotal;
      this.fishRow.replaceChildren(
        ...Array.from({ length: v.fishTotal }, () => {
          const f = el('span', 'fish-icon');
          f.innerHTML = FISH_SVG;
          return f;
        }),
      );
    }
    [...this.fishRow.children].forEach((f, i) => f.classList.toggle('got', i < v.fish));
    const label = `Poissons trouvés : ${v.fish} sur ${v.fishTotal}`;
    this.fishRow.setAttribute('role', 'img');
    this.fishRow.setAttribute('aria-label', label);
    this.fishRow.title = `${v.fish} / ${v.fishTotal} poissons`;
    this.fishCount.innerHTML = `<span class="fish-icon got">${FISH_SVG}</span><b>${v.fish}/${v.fishTotal}</b>`;
    this.fishCount.setAttribute('aria-label', label);

    this.objective.textContent = v.objective;
    this.frost.title = takeoverLabel(v.takeover);
    this.frostFill.style.width = `${v.takeover}%`;
    this.frostText.textContent = takeoverLabel(v.takeover);
    this.time.textContent = formatTime(v.seconds);

    this.soundBtn.innerHTML = v.muted ? SOUND_OFF : SOUND_ON;
    this.soundBtn.setAttribute('aria-label', v.muted ? 'Activer le son' : 'Couper le son');
    this.soundBtn.title = v.muted ? 'Activer le son (M)' : 'Couper le son (M)';
    this.soundBtn.setAttribute('aria-pressed', String(v.muted));
    this.rect = null;
  }

  /** A fish was just eaten: the counter "gulps" it. */
  gulp(): void {
    for (const e of [this.fishRow, this.fishCount]) {
      e.classList.remove('gulp');
      void e.offsetWidth; // restart the animation
      e.classList.add('gulp');
    }
  }

  /** Fades the dock while the penguin is behind it (viewport px). */
  setCovering(box: { x: number; y: number; w: number; h: number }): void {
    this.rect ??= this.dock.getBoundingClientRect();
    const r = this.rect;
    const hit = box.x < r.right && box.x + box.w > r.left && box.y < r.bottom && box.y + box.h > r.top;
    this.dock.classList.toggle('faded', hit);
  }

  /** Call after a resize or a move: the dock's position may have changed. */
  invalidate(): void {
    this.rect = null;
  }
}

function el(tag: string, className: string, text?: string): HTMLElement {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
}

function iconButton(className: string, label: string, icon: string, run: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className;
  b.setAttribute('aria-label', label);
  b.title = label;
  b.innerHTML = icon;
  b.addEventListener('click', run);
  // Keyboard players keep their keys for the game: no focus on click.
  b.addEventListener('pointerdown', (e) => e.preventDefault());
  return b;
}
