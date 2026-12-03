import type { Rect } from '../geom';

/**
 * X-ray view (key X): shows how the page was turned into a level. Each page
 * element that plays a part gets an outline and a label with its tag and its
 * game role; the actual collision shapes (platform tops, solid blocks) are
 * drawn on top. Everything is drawn in the game layer.
 */
export type XRole = 'plateforme' | 'rebord' | 'bloc' | 'échelle' | 'portail' | 'objectif' | 'glace' | 'départ';

export interface XEntry {
  rect: Rect;
  /** Tag name of the page element; absent for things the game added. */
  tag?: string;
  role: XRole;
  /** Extra text after the role, e.g. the portal's target. */
  detail?: string;
  /** Collision shapes of this element. */
  shapes: { rect: Rect; solid: boolean }[];
}

export class XRay {
  active = false;

  constructor(private readonly container: HTMLElement) {
    container.hidden = true;
  }

  toggle(): boolean {
    this.active = !this.active;
    this.container.hidden = !this.active;
    if (!this.active) this.container.replaceChildren();
    return this.active;
  }

  render(entries: readonly XEntry[]): void {
    if (!this.active) return;
    const nodes: HTMLElement[] = [];
    for (const e of entries) {
      const box = place(document.createElement('div'), e.rect);
      box.className = 'xr-box';
      box.dataset.role = e.role;
      const label = document.createElement('span');
      label.className = 'xr-label';
      label.textContent = `${e.tag ? `<${e.tag}> ` : ''}${e.role}${e.detail ? ` ${e.detail}` : ''}`;
      box.append(label);
      nodes.push(box);
      for (const s of e.shapes) {
        const shape = place(document.createElement('div'), s.rect);
        shape.className = s.solid ? 'xr-shape xr-solid' : 'xr-shape';
        shape.dataset.role = e.role;
        if (!s.solid) shape.style.height = '3px';
        nodes.push(shape);
      }
    }
    this.container.replaceChildren(...nodes);
  }
}

function place(el: HTMLElement, r: Rect): HTMLElement {
  el.style.transform = `translate3d(${r.x}px, ${r.y}px, 0)`;
  el.style.width = `${Math.max(1, r.w)}px`;
  el.style.height = `${Math.max(1, r.h)}px`;
  return el;
}
