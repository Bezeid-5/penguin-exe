import layerCss from './layer.css?inline';

/**
 * The game's own rendering layer (design amendment 1).
 *
 * Everything the game draws lives in shadow roots attached to two host
 * elements appended to <body>. The host page's DOM is never modified
 * otherwise, so frameworks such as React/Next do not see foreign nodes inside
 * their trees, and CSS cannot leak either way.
 *
 * Two hosts, because they need different stacking:
 * - `host` (z-index 0) holds the `world`: penguin, fish, ice, ledges, flag, in
 *   document coordinates. It paints above the page's normal content but under
 *   the page's own sticky/fixed UI (headers, menus, modals with z-index > 0),
 *   so the game never covers the app's navigation.
 * - `uiHost` (max z-index) holds the HUD, the overlay (win screen) and the
 *   screen-reader announcer, in viewport coordinates, always on top.
 *
 * The HUD is not a live region (its timer changes every second); messages for
 * screen readers go through `announce()`.
 */
export const HOST_ID = 'penguin-exe-root';
export const UI_HOST_ID = 'penguin-exe-ui';

export class Layer {
  readonly host: HTMLElement;
  readonly uiHost: HTMLElement;
  readonly world: HTMLElement;
  readonly hud: HTMLElement;
  readonly overlay: HTMLElement;
  readonly toasts: HTMLElement;
  readonly compass: HTMLElement;
  /** Touch pad (on-screen controls), under the panels. */
  readonly pad: HTMLElement;
  /** Guide and penguin speech bubble. */
  readonly bubble: HTMLElement;
  readonly announcer: HTMLElement;

  constructor(parent: HTMLElement = document.body) {
    document.getElementById(HOST_ID)?.remove();
    document.getElementById(UI_HOST_ID)?.remove();

    this.host = createHost(HOST_ID, '0');
    this.uiHost = createHost(UI_HOST_ID, '2147483000');

    this.world = div('world');
    this.hud = div('hud');
    this.overlay = div('overlay');
    this.overlay.hidden = true;
    this.toasts = div('toasts');
    this.compass = div('compass-layer');
    this.pad = div('pad-layer');
    this.bubble = div('bubble-layer');
    this.announcer = div('sr-only');
    this.announcer.setAttribute('role', 'status');
    this.announcer.setAttribute('aria-live', 'polite');

    attach(this.host, this.world);
    attach(this.uiHost, this.compass, this.toasts, this.pad, this.bubble, this.hud, this.overlay, this.announcer);
    parent.append(this.host, this.uiHost);
  }

  /** True for the game's own host elements. */
  owns(node: Node): boolean {
    return node === this.host || node === this.uiHost;
  }

  /** Adds a sub-layer to the world. Later sub-layers are drawn on top. */
  addWorldLayer(name: string): HTMLElement {
    const el = div(name);
    this.world.append(el);
    return el;
  }

  announce(message: string): void {
    this.announcer.textContent = message;
  }

  /**
   * Sizes the world layer to the page and clips it there, so the game's own
   * drawings (a fish flying in, snow near the edge) never make the page
   * wider or taller: no host scrollbar, and a stable page size for the scan.
   * `null` shrinks it to nothing, to measure the page without it.
   */
  fitPage(size: { width: number; height: number } | null): void {
    // A page no wider than the viewport: 100% (the exact viewport width).
    // A px width rounded from scrollWidth can overflow by a fraction of a
    // pixel and give the host page a horizontal scrollbar.
    const fits = size !== null && size.width <= document.documentElement.clientWidth;
    Object.assign(this.host.style, {
      width: size ? (fits ? '100%' : `${size.width}px`) : '0',
      height: size ? `${size.height}px` : '0',
      overflow: size ? 'clip' : 'hidden',
    });
  }

  destroy(): void {
    this.host.remove();
    this.uiHost.remove();
  }
}

function createHost(id: string, zIndex: string): HTMLElement {
  const host = document.createElement('div');
  host.id = id;
  // The game must never treat its own layer as part of the level.
  host.dataset.penguin = 'ignore';
  Object.assign(host.style, {
    position: 'absolute',
    top: '0',
    left: '0',
    width: '0',
    height: '0',
    overflow: 'visible',
    zIndex,
    pointerEvents: 'none',
  } satisfies Partial<CSSStyleDeclaration>);
  return host;
}

function attach(host: HTMLElement, ...children: HTMLElement[]): void {
  const root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = layerCss;
  root.append(style, ...children);
}

function div(className: string): HTMLElement {
  const el = document.createElement('div');
  el.className = className;
  return el;
}
