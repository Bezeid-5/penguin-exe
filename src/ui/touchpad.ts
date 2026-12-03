import type { Input } from '../core/input';
import { PadPointers } from '../core/touch';
import type { ActKind } from '../mechanics/act';

/**
 * On-screen controls for touch screens (French labels): a stick that appears
 * under the left thumb, a big Jump button and an Action button that shows only
 * when there is something to do (portal or peck). They feed the same `Input`
 * as the keyboard.
 *
 * Shown on coarse pointers or at the first touch, hidden at the first game
 * key. Only the pad's own gestures are blocked (`touch-action: none` and
 * preventDefault on its elements): the rest of the page scrolls and zooms as
 * usual.
 */
export type PadButton = 'stick' | 'jump' | 'act';

const RADIUS = 60;

const JUMP_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l7 8h-4.5v8h-5v-8H5z" fill="currentColor"/></svg>`;
const PORTAL_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="12" rx="6" ry="9" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/></svg>`;
const PECK_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9l16 3-16 3z" fill="currentColor"/></svg>`;

export class TouchPad {
  private readonly root: HTMLElement;
  private readonly zone: HTMLElement;
  private readonly base: HTMLElement;
  private readonly knob: HTMLElement;
  private readonly jump: HTMLButtonElement;
  private readonly act: HTMLButtonElement;
  private readonly pointers: PadPointers;
  private readonly coarse = window.matchMedia('(pointer: coarse)');
  private origin = { x: 0, y: 0 };
  private actKind: ActKind = null;
  private shown = false;
  private inset = -1;
  /** Called when the pad shows or hides (the game moves its HUD, rewords hints). */
  onVisibility?: (visible: boolean) => void;

  constructor(
    private readonly container: HTMLElement,
    private readonly input: Input,
  ) {
    this.pointers = new PadPointers(input, RADIUS);
    this.root = el('div', 'pad');
    this.root.hidden = true;
    this.zone = el('div', 'pad-zone');
    this.base = el('div', 'pad-base');
    this.knob = el('div', 'pad-knob');
    this.base.append(this.knob);
    this.zone.append(this.base);
    this.jump = button('pad-jump', 'Sauter', `${JUMP_ICON}<span>Saut</span>`);
    this.act = button('pad-act', 'Agir', '');
    this.act.hidden = true;
    const right = el('div', 'pad-right');
    right.append(this.act, this.jump);
    this.root.append(this.zone, right);
  }

  get visible(): boolean {
    return this.shown;
  }

  attach(): void {
    this.container.append(this.root);
    this.zone.addEventListener('pointerdown', this.onStickDown);
    this.zone.addEventListener('pointermove', this.onStickMove);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.zone.addEventListener(t, this.onUp);
      this.jump.addEventListener(t, this.onUp);
      this.act.addEventListener(t, this.onUp);
    }
    this.jump.addEventListener('pointerdown', (e) => this.onButtonDown(e, 'jump'));
    this.act.addEventListener('pointerdown', (e) => this.onButtonDown(e, 'act'));
    // No context menu or text selection on a long press.
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('touchstart', this.onTouch, { capture: true, passive: true });
    window.addEventListener('blur', this.release);
    window.addEventListener('resize', this.invalidate);
    this.input.onKey = () => this.setShown(false);
    if (this.coarse.matches) this.setShown(true);
  }

  detach(): void {
    this.release();
    window.removeEventListener('touchstart', this.onTouch, { capture: true });
    window.removeEventListener('blur', this.release);
    window.removeEventListener('resize', this.invalidate);
    this.input.onKey = undefined;
    this.root.remove();
  }

  /** What the Action button does now; null hides it. */
  setAct(kind: ActKind): void {
    if (kind === this.actKind) return;
    this.actKind = kind;
    this.act.hidden = kind === null;
    if (kind === null) {
      this.pointers.endAll();
      return;
    }
    const label = kind === 'portal' ? 'Portail' : 'Picorer';
    this.act.innerHTML = `${kind === 'portal' ? PORTAL_ICON : PECK_ICON}<span>${label}</span>`;
    this.act.setAttribute('aria-label', kind === 'portal' ? 'Agir : entrer dans le lien' : 'Agir : picorer le mot');
    this.act.dataset.kind = kind;
  }

  /** Space (px) the pad takes at the bottom of the viewport; 0 when hidden. */
  bottomInset(): number {
    if (!this.shown) return 0;
    if (this.inset < 0) {
      const r = this.root.getBoundingClientRect();
      this.inset = Math.max(0, window.innerHeight - r.top) + 16;
    }
    return this.inset;
  }

  /** Makes one control pulse (guide); null stops it. */
  pulse(which: PadButton | null): void {
    this.root.dataset.pulse = which ?? '';
  }

  private setShown(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on;
    this.root.hidden = !on;
    this.inset = -1;
    if (!on) this.release();
    this.onVisibility?.(on);
  }

  private readonly onTouch = (): void => this.setShown(true);

  private readonly invalidate = (): void => {
    this.inset = -1;
  };

  private readonly release = (): void => {
    this.pointers.endAll();
    this.base.classList.remove('on');
    this.knob.style.transform = '';
  };

  private readonly onStickDown = (e: PointerEvent): void => {
    e.preventDefault();
    if (!this.pointers.stickStart(e.pointerId)) return; // same finger again
    this.zone.setPointerCapture(e.pointerId);
    const z = this.zone.getBoundingClientRect();
    // The stick appears under the thumb, kept fully inside the zone.
    const x = Math.min(Math.max(e.clientX - z.left, RADIUS), z.width - RADIUS);
    const y = Math.min(Math.max(e.clientY - z.top, RADIUS), z.height - RADIUS);
    this.origin = { x: z.left + x, y: z.top + y };
    this.base.style.left = `${x}px`;
    this.base.style.top = `${y}px`;
    this.base.classList.add('on');
    this.onStickMove(e);
  };

  private readonly onStickMove = (e: PointerEvent): void => {
    if (!this.pointers.stickActive) return;
    e.preventDefault();
    let dx = e.clientX - this.origin.x;
    let dy = e.clientY - this.origin.y;
    const d = Math.hypot(dx, dy);
    if (d > RADIUS) {
      dx = (dx / d) * RADIUS;
      dy = (dy / d) * RADIUS;
    }
    this.knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    this.pointers.stickMove(e.pointerId, dx, dy);
  };

  private onButtonDown(e: PointerEvent, action: 'jump' | 'act'): void {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    this.pointers.button(e.pointerId, action);
    (e.currentTarget as HTMLElement).classList.add('down');
  }

  private readonly onUp = (e: PointerEvent): void => {
    this.pointers.end(e.pointerId);
    if (e.currentTarget === this.zone && !this.pointers.stickActive) {
      this.base.classList.remove('on');
      this.knob.style.transform = '';
    }
    if (e.currentTarget instanceof HTMLElement && e.currentTarget !== this.zone) e.currentTarget.classList.remove('down');
  };
}

function el(tag: string, className: string): HTMLElement {
  const e = document.createElement(tag);
  e.className = className;
  return e;
}

function button(className: string, label: string, html: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className;
  b.tabIndex = -1; // touch only: the keyboard has its own keys
  b.setAttribute('aria-label', label);
  b.innerHTML = html;
  return b;
}
