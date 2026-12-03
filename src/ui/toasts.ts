/**
 * Short messages above the HUD dock ("Poisson trouvé", first ladder…). At
 * most two at a time; each one disappears after a few seconds. They are also
 * sent to screen readers through the layer's announcer.
 */
export type ToastTone = 'info' | 'good' | 'portal';

export class Toasts {
  private readonly seen = new Set<string>();

  constructor(
    private readonly container: HTMLElement,
    private readonly announce: (message: string) => void,
  ) {}

  show(message: string, tone: ToastTone = 'info', ms = 2600): void {
    const t = document.createElement('div');
    t.className = `toast toast-${tone}`;
    t.textContent = message;
    this.container.append(t);
    while (this.container.children.length > 2) this.container.firstElementChild?.remove();
    this.announce(message);
    window.setTimeout(() => {
      t.classList.add('leaving');
      window.setTimeout(() => t.remove(), 300);
    }, ms);
  }

  /** Shows a message only the first time `id` is seen in this game. */
  once(id: string, message: string, tone: ToastTone = 'info', ms?: number): void {
    if (this.seen.has(id)) return;
    this.seen.add(id);
    this.show(message, tone, ms);
  }

  clear(): void {
    this.container.replaceChildren();
  }
}
