import type { Rect } from '../geom';
import type { Fx } from '../ui/fx';

/**
 * Peck (`F`): the penguin chips the word in front of its beak, or the one under
 * its feet. Visual only (design amendment 1): the word gets a cracked-ice
 * sticker drawn in the game layer from Range.getClientRects(); the page's text
 * and DOM are never changed. Marks follow their word after a layout change and
 * disappear if the word is gone. Pecking the same word again deepens the crack
 * (3 levels).
 */
interface Mark {
  node: Text;
  start: number;
  end: number;
  level: number;
  els: HTMLElement[];
}

const MAX_MARKS = 60;
const WORD_CHAR = /[\p{L}\p{N}'’-]/u;

export class Pecks {
  private marks: Mark[] = [];
  private allowed = new Set<Text>();

  constructor(
    private readonly container: HTMLElement,
    private readonly fx: Fx,
  ) {}

  get count(): number {
    return this.marks.length;
  }

  /** Text nodes that are part of the level (others cannot be pecked). */
  setAllowed(nodes: readonly Text[]): void {
    this.allowed = new Set(nodes);
  }

  /**
   * Pecks the first word found at one of `points` (document px). Returns the
   * word, or null if there is none in reach.
   */
  peck(points: readonly { x: number; y: number }[]): string | null {
    for (const p of points) {
      const hit = this.wordAt(p.x, p.y);
      if (!hit) continue;
      const { node, start, end } = hit;
      let mark = this.marks.find((m) => m.node === node && m.start === start && m.end === end);
      if (mark) {
        mark.level = Math.min(3, mark.level + 1);
      } else {
        mark = { node, start, end, level: 1, els: [] };
        this.marks.push(mark);
        if (this.marks.length > MAX_MARKS) this.remove(this.marks.shift()!);
      }
      this.draw(mark);
      this.fx.burst(p.x, p.y, 'debris');
      return node.data.slice(start, end);
    }
    const p = points[0];
    if (p) this.fx.burst(p.x, p.y, 'snow');
    return null;
  }

  /** True if one of `points` (document px) is on a word that can be pecked. */
  canPeck(points: readonly { x: number; y: number }[]): boolean {
    return points.some((p) => this.wordAt(p.x, p.y) !== null);
  }

  /** Re-places every mark on its word (after a rescan). */
  layout(): void {
    this.marks = this.marks.filter((m) => {
      const ok = m.node.isConnected && m.end <= m.node.length && this.allowed.has(m.node);
      if (!ok) this.remove(m);
      return ok;
    });
    for (const m of this.marks) this.draw(m);
  }

  clear(): void {
    for (const m of this.marks) this.remove(m);
    this.marks = [];
  }

  private remove(m: Mark): void {
    for (const el of m.els) el.remove();
    m.els = [];
  }

  private draw(m: Mark): void {
    const rects = wordRects(m.node, m.start, m.end);
    while (m.els.length > rects.length) m.els.pop()!.remove();
    while (m.els.length < rects.length) {
      const el = document.createElement('div');
      el.className = 'peck';
      this.container.append(el);
      m.els.push(el);
    }
    rects.forEach((r, i) => {
      const el = m.els[i]!;
      el.dataset.level = String(m.level);
      el.style.transform = `translate3d(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px, 0)`;
      el.style.width = `${r.w.toFixed(1)}px`;
      el.style.height = `${r.h.toFixed(1)}px`;
    });
  }

  /** The word under a point (document px), if it belongs to the level. */
  private wordAt(x: number, y: number): { node: Text; start: number; end: number } | null {
    const vx = x - window.scrollX;
    const vy = y - window.scrollY;
    if (vx < 0 || vy < 0 || vx > window.innerWidth || vy > window.innerHeight) return null;
    const caret = caretAt(vx, vy);
    if (!caret || !(caret.node instanceof Text) || !this.allowed.has(caret.node)) return null;
    const node = caret.node;
    const text = node.data;
    let start = Math.min(caret.offset, text.length);
    let end = start;
    while (start > 0 && WORD_CHAR.test(text[start - 1]!)) start--;
    while (end < text.length && WORD_CHAR.test(text[end]!)) end++;
    if (end - start < 1) return null;
    // Caret APIs return the nearest caret even far from any text: check the
    // point really is on the word (a few px of slack).
    const slack = 4;
    const on = wordRects(node, start, end).some(
      (r) => x >= r.x - slack && x <= r.x + r.w + slack && y >= r.y - slack && y <= r.y + r.h + slack,
    );
    return on ? { node, start, end } : null;
  }
}

function wordRects(node: Text, start: number, end: number): Rect[] {
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, end);
  const out: Rect[] = [];
  for (const r of range.getClientRects()) {
    if (r.width < 1 || r.height < 1) continue;
    out.push({ x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height });
  }
  range.detach();
  return out;
}

interface CaretDoc {
  caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  caretRangeFromPoint?: (x: number, y: number) => Range | null;
}

/** Text position under a viewport point. The game's layers are click-through, so they are skipped. */
function caretAt(x: number, y: number): { node: Node; offset: number } | null {
  const doc = document as unknown as CaretDoc;
  if (doc.caretPositionFromPoint) {
    const p = doc.caretPositionFromPoint(x, y);
    return p ? { node: p.offsetNode, offset: p.offset } : null;
  }
  const r = doc.caretRangeFromPoint?.(x, y);
  return r ? { node: r.startContainer, offset: r.startOffset } : null;
}
