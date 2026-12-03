/**
 * Calls `onChange` (debounced) when the page layout may have moved: resize,
 * DOM changes (e.g. a React re-render), <details> opening, web fonts loading,
 * images or videos loading late (a host app that lazy-loads its media: walls
 * and backdrops depend on their size). Changes inside the game's own layer
 * are ignored.
 */
export class LayoutWatcher {
  private readonly resize: ResizeObserver;
  private readonly mutations: MutationObserver;
  private timer: number | undefined;
  private stopped = false;

  constructor(
    root: Element,
    /** True for the game's own nodes, whose changes are ignored. */
    private readonly owns: (node: Node) => boolean,
    private readonly onChange: () => void,
    private readonly delay = 120,
  ) {
    this.resize = new ResizeObserver(() => this.schedule());
    this.resize.observe(document.documentElement);
    // The game's layer is sized to the page and holds the document's size:
    // body's own box still shrinks when the content does.
    if (document.body) this.resize.observe(document.body);
    if (root !== document.documentElement) this.resize.observe(root);

    this.mutations = new MutationObserver((records) => {
      if (records.some((r) => !this.isOwn(r))) this.schedule();
    });
    this.mutations.observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'open', 'hidden'],
    });

    window.addEventListener('resize', this.schedule);
    // `load` does not bubble: listen in the capture phase to see every <img>,
    // <iframe>, <video> (loadeddata) of the page, whenever it finishes.
    document.addEventListener('load', this.onMediaLoad, true);
    document.addEventListener('loadeddata', this.onMediaLoad, true);
    document.fonts?.ready.then(() => this.schedule());
    // `ready` settles once; fonts loaded later fire `loadingdone`.
    document.fonts?.addEventListener?.('loadingdone', this.schedule);
  }

  disconnect(): void {
    this.stopped = true;
    this.resize.disconnect();
    this.mutations.disconnect();
    window.removeEventListener('resize', this.schedule);
    document.removeEventListener('load', this.onMediaLoad, true);
    document.removeEventListener('loadeddata', this.onMediaLoad, true);
    document.fonts?.removeEventListener?.('loadingdone', this.schedule);
    window.clearTimeout(this.timer);
  }

  private readonly onMediaLoad = (e: Event): void => {
    const t = e.target;
    if (t instanceof Node && !this.owns(t)) this.schedule();
  };

  private isOwn(r: MutationRecord): boolean {
    for (let n: Node | null = r.target; n; n = n.parentNode) if (this.owns(n)) return true;
    const nodes = [...r.addedNodes, ...r.removedNodes];
    return nodes.length > 0 && nodes.every((n) => this.owns(n));
  }

  private readonly schedule = (): void => {
    if (this.stopped) return;
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      if (!this.stopped) this.onChange();
    }, this.delay);
  };
}
