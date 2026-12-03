/**
 * Calls `onChange` (debounced) when the page layout may have moved: resize,
 * DOM changes (e.g. a React re-render), <details> opening, web fonts loading.
 * Changes inside the game's own layer are ignored.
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
    document.fonts?.ready.then(() => this.schedule());
  }

  disconnect(): void {
    this.stopped = true;
    this.resize.disconnect();
    this.mutations.disconnect();
    window.removeEventListener('resize', this.schedule);
    window.clearTimeout(this.timer);
  }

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
