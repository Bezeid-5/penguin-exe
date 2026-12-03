import { FISH_SVG } from './sprites';

/**
 * Heads-up display (French): a dock at the bottom centre of the screen with
 * the fish found (one icon per fish), the current objective, the share of the
 * page frozen and the time. Only changed values touch the DOM.
 */
export interface HudValues {
  fish: number;
  fishTotal: number;
  takeover: number;
  seconds: number;
  objective: string;
}

export function formatTime(seconds: number): string {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class Hud {
  private readonly dock: HTMLElement;
  private readonly fishRow: HTMLElement;
  private readonly objective: HTMLElement;
  private readonly frostFill: HTMLElement;
  private readonly frostText: HTMLElement;
  private readonly time: HTMLElement;
  private fishTotal = -1;
  private last = '';
  private rect: DOMRect | null = null;

  constructor(container: HTMLElement) {
    container.replaceChildren();
    this.dock = el('div', 'dock');

    this.fishRow = el('div', 'fish-row');
    this.objective = el('div', 'objective');

    const frost = el('div', 'frost');
    frost.title = 'Part de la page gelée';
    const bar = el('span', 'frost-bar');
    this.frostFill = el('i', '');
    bar.append(this.frostFill);
    this.frostText = el('span', 'frost-text');
    frost.append(el('span', 'frost-icon', '❄'), bar, this.frostText);

    this.time = el('div', 'time');
    this.time.title = 'Temps';

    const help = el('div', 'help-chip');
    help.innerHTML = '<kbd>H</kbd> Aide';

    this.dock.append(this.fishRow, this.objective, frost, this.time, help);
    container.append(this.dock);
  }

  update(v: HudValues): void {
    const key = `${v.fish}/${v.fishTotal}|${v.takeover}|${Math.floor(v.seconds)}|${v.objective}`;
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
    this.fishRow.setAttribute('role', 'img');
    this.fishRow.setAttribute('aria-label', `Poissons trouvés : ${v.fish} sur ${v.fishTotal}`);
    this.fishRow.title = `${v.fish} / ${v.fishTotal} poissons`;

    this.objective.textContent = v.objective;
    this.frostFill.style.width = `${v.takeover}%`;
    this.frostText.textContent = `${v.takeover} %`;
    this.time.textContent = formatTime(v.seconds);
    this.rect = null;
  }

  /** Fades the dock while the penguin is behind it (viewport px). */
  setCovering(box: { x: number; y: number; w: number; h: number }): void {
    this.rect ??= this.dock.getBoundingClientRect();
    const r = this.rect;
    const hit = box.x < r.right && box.x + box.w > r.left && box.y < r.bottom && box.y + box.h > r.top;
    this.dock.classList.toggle('faded', hit);
  }

  /** Call after a resize: the dock's position may have changed. */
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
