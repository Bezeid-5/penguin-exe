import layerCss from './layer.css?inline';

/**
 * The game's own rendering layer (design amendment 1).
 *
 * Everything the game draws (penguin, fish, debris, HUD, overlays) lives in a
 * single shadow root attached to one host element appended to <body>. The host
 * page's DOM is never modified otherwise, so frameworks such as React/Next do
 * not see foreign nodes inside their trees, and CSS cannot leak either way.
 *
 * - `world`: absolutely positioned at the document origin. Children use
 *   document coordinates (rect + scroll), so they scroll with the page.
 * - `hud`: position: fixed, viewport coordinates.
 */
export const HOST_ID = 'penguin-exe-root';

export class Layer {
  readonly host: HTMLElement;
  readonly root: ShadowRoot;
  readonly world: HTMLElement;
  readonly hud: HTMLElement;

  constructor(parent: HTMLElement = document.body) {
    document.getElementById(HOST_ID)?.remove();

    this.host = document.createElement('div');
    this.host.id = HOST_ID;
    // The game must never treat its own layer as part of the level.
    this.host.dataset.penguin = 'ignore';
    Object.assign(this.host.style, {
      position: 'absolute',
      top: '0',
      left: '0',
      width: '0',
      height: '0',
      overflow: 'visible',
      zIndex: '2147483000',
      pointerEvents: 'none',
    } satisfies Partial<CSSStyleDeclaration>);

    this.root = this.host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = layerCss;

    this.world = document.createElement('div');
    this.world.className = 'world';

    this.hud = document.createElement('div');
    this.hud.className = 'hud';
    this.hud.setAttribute('role', 'status');
    this.hud.setAttribute('aria-live', 'polite');

    this.root.append(style, this.world, this.hud);
    parent.append(this.host);
  }

  destroy(): void {
    this.host.remove();
  }
}
