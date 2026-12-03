import { ARROW_SVG, FISH_SVG, FLAG_SVG } from './sprites';

/**
 * Edge-of-screen pointer toward the current target (nearest fish, or the flag
 * once every fish is found) when that target is off screen.
 */
export type CompassIcon = 'fish' | 'flag';

export class Compass {
  private readonly el: HTMLElement;
  private readonly arrow: HTMLElement;
  private readonly icon: HTMLElement;
  private iconKind: CompassIcon | null = null;
  private topInset = 0;

  /** Height of the page's fixed header: the pointer stays below it. */
  setTopInset(px: number): void {
    this.topInset = px;
  }

  constructor(container: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'compass';
    this.el.hidden = true;
    this.arrow = document.createElement('div');
    this.arrow.className = 'compass-arrow';
    this.arrow.innerHTML = ARROW_SVG;
    this.icon = document.createElement('div');
    this.icon.className = 'compass-icon';
    this.el.append(this.arrow, this.icon);
    container.append(this.el);
  }

  hide(): void {
    this.el.hidden = true;
  }

  /** Target in document px. Insets keep the pointer clear of the HUD and headers. */
  point(tx: number, ty: number, kind: CompassIcon): void {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const x = tx - window.scrollX;
    const y = ty - window.scrollY;
    const margin = 24;
    if (x > margin && x < vw - margin && y > margin && y < vh - margin) {
      this.el.hidden = true;
      return;
    }
    const top = Math.max(60, this.topInset + 36);
    const bottom = vh - 110;
    const left = 36;
    const right = vw - 36;
    const cx = vw / 2;
    const cy = (top + bottom) / 2;
    const dx = x - cx;
    const dy = y - cy;
    // Scale the direction until it touches the inset rectangle.
    const sx = dx === 0 ? Infinity : (dx > 0 ? right - cx : left - cx) / dx;
    const sy = dy === 0 ? Infinity : (dy > 0 ? bottom - cy : top - cy) / dy;
    const s = Math.min(sx, sy);
    const px = cx + dx * s;
    const py = cy + dy * s;

    if (kind !== this.iconKind) {
      this.iconKind = kind;
      this.icon.innerHTML = kind === 'fish' ? FISH_SVG : FLAG_SVG;
      this.el.dataset.kind = kind;
    }
    this.el.style.transform = `translate(${px.toFixed(0)}px, ${py.toFixed(0)}px)`;
    this.arrow.style.rotate = `${Math.atan2(dy, dx).toFixed(3)}rad`;
    this.el.hidden = false;
  }
}
