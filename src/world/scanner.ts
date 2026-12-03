import { KEY_BOUNDS, type Collider } from '../physics/collide';
import type { Rect } from '../geom';
import { parseLineHeight } from './sizing';

/**
 * Turns the page into colliders. Read-only: it never modifies the page.
 *
 * - Each rendered line of text is a one-way platform (Range.getClientRects).
 * - Form controls, images, media and [data-penguin="solid"] are solid blocks.
 * - Boxes with a visible background or top border (cards, banners, figures)
 *   give a one-way platform along their top edge.
 * - Skipped: [data-penguin="ignore"], display:none, and position:fixed/sticky
 *   elements with their descendants (amendment 3). The game's own layer is
 *   marked data-penguin="ignore".
 *
 * Every collider has a `key`: the index, in `elements`, of the page element it
 * belongs to (the block that holds a text line, the control, the box). The
 * freeze mechanic counts elements by key.
 */
export interface ScanResult {
  colliders: Collider[];
  elements: Element[];
  lineHeights: number[];
  textNodes: Text[];
  goalKey: number;
  pageWidth: number;
  pageHeight: number;
}

const SOLID_TAGS = new Set([
  'button', 'input', 'textarea', 'select', 'img', 'video', 'canvas', 'iframe',
  'svg', 'object', 'embed', 'meter', 'progress',
]);
const SKIP_TAGS = new Set(['script', 'style', 'noscript', 'template', 'head', 'link', 'meta']);
const NO_BOX_TAGS = new Set(['html', 'body', 'main']);
const MIN_BOX_WIDTH = 24;
const BOX_PLATFORM_HEIGHT = 12;

interface LineRect extends Rect {
  key: number;
}

export function scanPage(root: Element): ScanResult {
  const sx = window.scrollX;
  const sy = window.scrollY;
  const styles = new Map<Element, CSSStyleDeclaration>();
  const style = (el: Element): CSSStyleDeclaration => {
    let s = styles.get(el);
    if (!s) {
      s = getComputedStyle(el);
      styles.set(el, s);
    }
    return s;
  };

  const elements: Element[] = [];
  const keyIndex = new Map<Element, number>();
  const lineHeights: number[] = [];
  const keyOf = (el: Element): number => {
    let k = keyIndex.get(el);
    if (k === undefined) {
      k = elements.length;
      elements.push(el);
      keyIndex.set(el, k);
    }
    return k;
  };

  const colliders: Collider[] = [];
  let nextId = 0;
  const addCollider = (r: DOMRect, kind: Collider['kind'], key: number, h = r.height): void => {
    colliders.push({ id: nextId++, kind, key, x: r.left + sx, y: r.top + sy, w: r.width, h });
  };

  const solidEls = new Set<Node>();
  const textNodes: Text[] = [];
  const lines: LineRect[] = [];
  const range = document.createRange();

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node.parentNode && solidEls.has(node.parentNode)) return NodeFilter.FILTER_REJECT;
      if (node.nodeType === Node.TEXT_NODE) {
        return /\S/.test((node as Text).data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
      const el = node as Element;
      if (SKIP_TAGS.has(el.localName)) return NodeFilter.FILTER_REJECT;
      // Also skips the game's own hosts, which carry data-penguin="ignore".
      if (el.getAttribute('data-penguin') === 'ignore') return NodeFilter.FILTER_REJECT;
      const s = style(el);
      if (s.display === 'none' || s.position === 'fixed' || s.position === 'sticky') {
        return NodeFilter.FILTER_REJECT;
      }
      if (SOLID_TAGS.has(el.localName) || el.getAttribute('data-penguin') === 'solid') solidEls.add(el);
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node as Text;
      const parent = text.parentElement;
      if (!parent || style(parent).visibility !== 'visible') continue;
      const block = blockOf(parent, root, style);
      const blockRect = block.getBoundingClientRect();
      // Visually hidden text (e.g. .sr-only) must not become invisible platforms.
      if (blockRect.width <= 1 || blockRect.height <= 1) continue;
      range.selectNodeContents(text);
      const key = keyOf(block);
      let found = false;
      for (const r of range.getClientRects()) {
        if (r.width < 2 || r.height < 4) continue;
        lines.push({ key, x: r.left + sx, y: r.top + sy, w: r.width, h: r.height });
        found = true;
      }
      if (found) textNodes.push(text);
      continue;
    }

    const el = node as Element;
    const s = style(el);
    if (s.visibility !== 'visible') continue;

    if (solidEls.has(el)) {
      const r = el.getBoundingClientRect();
      if (r.width >= 4 && r.height >= 4) addCollider(r, 'solid', keyOf(el));
      continue;
    }

    if (!NO_BOX_TAGS.has(el.localName) && !s.display.startsWith('inline') && hasVisibleBox(s)) {
      const r = el.getBoundingClientRect();
      if (r.width >= MIN_BOX_WIDTH && r.height >= 6) {
        addCollider(r, 'platform', keyOf(el), Math.min(r.height, BOX_PLATFORM_HEIGHT));
      }
    }
  }
  range.detach();

  for (const line of mergeLines(lines)) {
    colliders.push({ id: nextId++, kind: 'platform', key: line.key, x: line.x, y: line.y, w: line.w, h: line.h });
  }

  // Line-height of every text block, for the penguin's size.
  for (const key of new Set(lines.map((l) => l.key))) {
    const s = style(elements[key]!);
    lineHeights.push(parseLineHeight(s.lineHeight, s.fontSize));
  }

  const doc = document.documentElement;
  const pageWidth = Math.max(doc.scrollWidth, doc.clientWidth);
  const pageHeight = Math.max(doc.scrollHeight, doc.clientHeight);
  // Floor under the page and walls on both sides.
  colliders.push(
    { id: nextId++, kind: 'solid', key: KEY_BOUNDS, x: -1000, y: pageHeight, w: pageWidth + 2000, h: 1000 },
    { id: nextId++, kind: 'solid', key: KEY_BOUNDS, x: -1000, y: -10000, w: 1000, h: pageHeight + 20000 },
    { id: nextId++, kind: 'solid', key: KEY_BOUNDS, x: pageWidth, y: -10000, w: 1000, h: pageHeight + 20000 },
  );

  return {
    colliders,
    elements,
    lineHeights,
    textNodes,
    goalKey: findGoalKey(root, keyIndex, colliders),
    pageWidth,
    pageHeight,
  };
}

/** Nearest ancestor that is not a plain inline box: the element a text line belongs to. */
function blockOf(el: Element, root: Element, style: (el: Element) => CSSStyleDeclaration): Element {
  let e = el;
  while (e !== root && e.parentElement) {
    const d = style(e).display;
    if (d !== 'inline' && d !== 'contents') break;
    e = e.parentElement;
  }
  return e;
}

function hasVisibleBox(s: CSSStyleDeclaration): boolean {
  if (s.backgroundImage !== 'none') return true;
  if (!isTransparent(s.backgroundColor)) return true;
  return parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== 'none' && !isTransparent(s.borderTopColor);
}

function isTransparent(color: string): boolean {
  if (color === 'transparent') return true;
  const m = /rgba?\(([^)]+)\)/.exec(color);
  if (!m) return false;
  const parts = m[1]!.split(/[\s,/]+/).filter(Boolean);
  return parts.length === 4 && parseFloat(parts[3]!) === 0;
}

/**
 * Joins the pieces of one visual line of one block (text split by <a>,
 * <strong>…). Pieces of the same block whose tops are within 4 px form a row
 * (inline pieces in another font can be off by a pixel or two); inside a row,
 * pieces closer than 16 px are merged.
 */
export function mergeLines(lines: readonly LineRect[]): LineRect[] {
  const sorted = [...lines].sort((a, b) => a.key - b.key || a.y - b.y);
  const out: LineRect[] = [];
  let i = 0;
  while (i < sorted.length) {
    const first = sorted[i]!;
    let j = i + 1;
    while (j < sorted.length && sorted[j]!.key === first.key && sorted[j]!.y - first.y <= 4) j++;
    const row = sorted.slice(i, j).sort((a, b) => a.x - b.x);
    let cur: LineRect = { ...row[0]! };
    for (const l of row.slice(1)) {
      if (l.x <= cur.x + cur.w + 16) {
        const y = Math.min(cur.y, l.y);
        cur.h = Math.max(cur.y + cur.h, l.y + l.h) - y;
        cur.w = Math.max(cur.x + cur.w, l.x + l.w) - cur.x;
        cur.y = y;
      } else {
        out.push(cur);
        cur = { ...l };
      }
    }
    out.push(cur);
    i = j;
  }
  return out;
}

/** [data-penguin="goal"], else the first <h1>, else the highest text line. */
function findGoalKey(root: Element, keyIndex: Map<Element, number>, colliders: readonly Collider[]): number {
  for (const sel of ['[data-penguin="goal"]', 'h1']) {
    const el = root.querySelector(sel);
    const key = el ? keyIndex.get(el) : undefined;
    if (key !== undefined && colliders.some((c) => c.key === key)) return key;
  }
  let best: Collider | null = null;
  for (const c of colliders) {
    if (c.key >= 0 && c.kind === 'platform' && (!best || c.y < best.y)) best = c;
  }
  return best ? best.key : KEY_BOUNDS;
}
