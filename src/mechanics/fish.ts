import { overlaps, type Rect } from '../geom';
import { FISH_SVG } from '../ui/sprites';

/**
 * Fish hidden in the page's text. Each fish is anchored to a word (text node +
 * offsets) and drawn in the game layer just above it; the page is not changed
 * (amendment 1). After a layout change, fish follow their word; if the word is
 * gone (re-render, text removed), the fish moves to another word.
 *
 * A fish never covers text: it only goes above a word where its spot is free
 * of every text line, block and other fish (`setObstacles`). In dense text
 * that means the first line of a paragraph, a heading, a list item. If a
 * reflow makes a fish cover text, it moves to another free word.
 */
interface Fish {
  node: Text;
  start: number;
  end: number;
  rect: Rect | null;
  collected: boolean;
  el: HTMLElement;
}

interface WordRef {
  node: Text;
  start: number;
  end: number;
  y: number;
  rect: DOMRect;
}

const WORD = /\p{L}{4,}/gu;
const MAX_WORDS = 3000;

export class FishSchool {
  private fish: Fish[] = [];
  private size = { w: 20, h: 14 };
  private obstacles: readonly Rect[] = [];

  constructor(private readonly container: HTMLElement) {}

  get total(): number {
    return this.fish.length;
  }

  get collected(): number {
    return this.fish.reduce((n, f) => n + (f.collected ? 1 : 0), 0);
  }

  /** Text lines and blocks (document px) a fish must not cover. */
  setObstacles(rects: readonly Rect[]): void {
    this.obstacles = rects;
  }

  /** Picks `count` words spread from top to bottom of the page, outside `avoid`. */
  place(textNodes: readonly Text[], count: number, avoid: Element | undefined, H: number): void {
    this.clear();
    this.setSize(H);
    const words = this.freeWords(collectWords(textNodes, avoid));
    const picks = spreadPick(words, count);
    for (const w of picks) {
      const el = document.createElement('div');
      el.className = 'fish';
      el.innerHTML = FISH_SVG;
      this.container.append(el);
      this.fish.push({ node: w.node, start: w.start, end: w.end, rect: null, collected: false, el });
    }
    this.layout(textNodes, avoid);
  }

  /** Recomputes positions after a layout change. */
  layout(textNodes: readonly Text[], avoid: Element | undefined, H?: number): void {
    if (H !== undefined) this.setSize(H);
    let spare: WordRef[] | null = null;
    const placed: Rect[] = [];
    for (const f of this.fish) {
      if (f.collected) continue;
      let r = wordRect(f.node, f.start, f.end);
      if (r && !this.isFree(this.spotFor(r), placed)) r = null;
      if (!r) {
        spare ??= this.freeWords(collectWords(textNodes, avoid)).filter(
          (w) => !this.fish.some((o) => o.node === w.node && o.start === w.start),
        );
        const w = spare.splice(Math.floor(Math.random() * spare.length), 1)[0];
        if (w) {
          f.node = w.node;
          f.start = w.start;
          f.end = w.end;
          r = wordRect(w.node, w.start, w.end);
          // Two fish could get spots that touch: take a free spot if there is one.
          if (r && !this.isFree(this.spotFor(r), placed)) {
            const alt = spare.findIndex((o) => this.isFree(this.spotFor(o.rect), placed));
            if (alt >= 0) {
              const o = spare.splice(alt, 1)[0]!;
              f.node = o.node;
              f.start = o.start;
              f.end = o.end;
              r = wordRect(o.node, o.start, o.end);
            }
          }
        }
      }
      if (!r) {
        // No word left anywhere: count it as found so the game stays winnable.
        f.collected = true;
        f.el.remove();
        continue;
      }
      f.rect = this.spotFor(r);
      placed.push(f.rect);
      f.el.style.transform = `translate3d(${f.rect.x}px, ${f.rect.y}px, 0)`;
    }
  }

  /** Collects every fish touching `box`. Returns how many were collected now. */
  collect(box: Rect): number {
    let n = 0;
    for (const f of this.fish) {
      if (f.collected || !f.rect || !overlaps(box, f.rect)) continue;
      f.collected = true;
      n++;
      f.el.classList.add('eaten');
      f.el.addEventListener('animationend', () => f.el.remove(), { once: true });
      // Fallback if animations are disabled (reduced motion).
      window.setTimeout(() => f.el.remove(), 600);
    }
    return n;
  }

  /** Centre of the uncollected fish closest to (x, y), document px. */
  nearest(x: number, y: number): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bestD = Infinity;
    for (const f of this.fish) {
      if (f.collected || !f.rect) continue;
      const cx = f.rect.x + f.rect.w / 2;
      const cy = f.rect.y + f.rect.h / 2;
      const d = (cx - x) ** 2 + (cy - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = { x: cx, y: cy };
      }
    }
    return best;
  }

  clear(): void {
    for (const f of this.fish) f.el.remove();
    this.fish = [];
  }

  /** Where a fish above this word would be (document px). */
  private spotFor(r: DOMRect): Rect {
    return {
      x: r.left + window.scrollX + r.width / 2 - this.size.w / 2,
      y: r.top + window.scrollY - this.size.h - 2,
      w: this.size.w,
      h: this.size.h,
    };
  }

  private isFree(spot: Rect, others: readonly Rect[] = []): boolean {
    return !this.obstacles.some((o) => overlaps(spot, o)) && !others.some((o) => overlaps(spot, o));
  }

  /** Words with a free spot above them; all words if none has one (fish must exist). */
  private freeWords(words: WordRef[]): WordRef[] {
    const free = words.filter((w) => this.isFree(this.spotFor(w.rect)));
    return free.length > 0 ? free : words;
  }

  private setSize(H: number): void {
    this.size = { w: Math.round(H * 0.55), h: Math.round(H * 0.38) };
    this.container.style.setProperty('--fish-w', `${this.size.w}px`);
    this.container.style.setProperty('--fish-h', `${this.size.h}px`);
  }
}

function wordRect(node: Text, start: number, end: number): DOMRect | null {
  if (!node.isConnected || end > node.length) return null;
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, end);
  const r = range.getClientRects()[0];
  return r && r.width > 0 && r.height > 0 ? r : null;
}

function collectWords(textNodes: readonly Text[], avoid: Element | undefined): WordRef[] {
  const out: WordRef[] = [];
  for (const node of textNodes) {
    if (avoid?.contains(node)) continue;
    for (const m of node.data.matchAll(WORD)) {
      const start = m.index;
      const end = start + m[0].length;
      const r = wordRect(node, start, end);
      if (r) out.push({ node, start, end, y: r.top + window.scrollY, rect: r });
      if (out.length >= MAX_WORDS) return out;
    }
  }
  return out;
}

/** Splits the words, sorted by height on the page, into `count` bands and picks one per band. */
function spreadPick(words: WordRef[], count: number): WordRef[] {
  if (words.length <= count) return words;
  const sorted = [...words].sort((a, b) => a.y - b.y);
  const picks: WordRef[] = [];
  const band = sorted.length / count;
  for (let i = 0; i < count; i++) {
    const from = Math.floor(i * band);
    const to = Math.max(from + 1, Math.floor((i + 1) * band));
    picks.push(sorted[from + Math.floor(Math.random() * (to - from))]!);
  }
  return picks;
}
