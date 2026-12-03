/** Heads-up display (French). Only changed values touch the DOM. */
export interface HudValues {
  fish: number;
  fishTotal: number;
  takeover: number;
  seconds: number;
  paused: boolean;
}

export function formatTime(seconds: number): string {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class Hud {
  private readonly fish: HTMLElement;
  private readonly takeover: HTMLElement;
  private readonly time: HTMLElement;
  private readonly hint: HTMLElement;
  private last = '';

  constructor(container: HTMLElement) {
    container.replaceChildren();
    this.fish = span(container, 'Poissons');
    this.takeover = span(container, 'Page gelée');
    this.time = span(container, 'Temps');
    this.hint = span(container);
    this.hint.className = 'hint';
  }

  update(v: HudValues): void {
    const key = `${v.fish}/${v.fishTotal}|${v.takeover}|${Math.floor(v.seconds)}|${v.paused}`;
    if (key === this.last) return;
    this.last = key;
    this.fish.textContent = `🐟 ${v.fish}/${v.fishTotal}`;
    this.takeover.textContent = `❄️ ${v.takeover} %`;
    this.time.textContent = `⏱ ${formatTime(v.seconds)}`;
    this.hint.textContent = v.paused
      ? '⏸ En pause · Échap : reprendre · R : recommencer · P : quitter'
      : 'Échap : pause · R : recommencer · P : quitter';
  }
}

function span(parent: HTMLElement, title?: string): HTMLElement {
  const el = document.createElement('span');
  if (title) el.title = title;
  parent.append(el);
  return el;
}
