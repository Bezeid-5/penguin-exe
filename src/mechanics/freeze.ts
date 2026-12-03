import type { Collider } from '../physics/collide';

/**
 * "The takeover": every page element the penguin lands on freezes. The ice is
 * drawn in the game layer over the element's colliders (amendment 1: no class
 * or style is added to the host page). Frozen elements are slippery.
 */
export class Freeze {
  private readonly frozen = new Set<number>();
  private eligible = 0;

  constructor(private readonly container: HTMLElement) {}

  /** Page elements that can be frozen: those with a collider, plus `extra` (ladders). */
  setEligible(colliders: readonly Collider[], extra: readonly number[] = []): void {
    this.eligible = new Set([...colliders.filter((c) => c.key >= 0).map((c) => c.key), ...extra]).size;
  }

  isFrozen(key: number): boolean {
    return this.frozen.has(key);
  }

  /** Returns true if the element was not frozen before. */
  freeze(key: number): boolean {
    if (key < 0 || this.frozen.has(key)) return false;
    this.frozen.add(key);
    return true;
  }

  /** Share of the page taken over, 0–100. */
  get percent(): number {
    return this.eligible ? Math.round((100 * this.frozen.size) / this.eligible) : 0;
  }

  reset(): void {
    this.frozen.clear();
    this.container.replaceChildren();
  }

  /** Redraws the ice on every collider of every frozen element. */
  render(colliders: readonly Collider[]): void {
    const parts: HTMLElement[] = [];
    for (const c of colliders) {
      if (!this.frozen.has(c.key)) continue;
      const el = document.createElement('div');
      el.className = c.kind === 'solid' ? 'ice ice-solid' : 'ice';
      el.style.transform = `translate3d(${c.x}px, ${c.y}px, 0)`;
      el.style.width = `${c.w}px`;
      if (c.kind === 'solid') el.style.height = `${c.h}px`;
      parts.push(el);
    }
    this.container.replaceChildren(...parts);
  }
}
