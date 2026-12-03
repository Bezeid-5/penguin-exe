import { KEY_BOUNDS, type Collider } from '../physics/collide';
import { median, overlaps, type Rect } from '../geom';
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
 * - Lists (<ul>, <ol> with 2+ items, or [data-penguin="ladder"]) are ladders.
 * - Same-page anchor links (<a href="#id">) whose target is in the level are
 *   portals.
 *
 * Every collider has a `key`: the index, in `elements`, of the page element it
 * belongs to (the block that holds a text line, the control, the box). The
 * freeze mechanic counts elements by key. `roles[key]` says what the element
 * became in the game (used by the X-ray view).
 */
export type Role = 'text' | 'box' | 'solid' | 'ladder' | 'portal';

export interface Ladder extends Rect {
  key: number;
  /** Left padding of the list: the marker column, where the ladder is drawn. */
  padLeft: number;
  /** Top of each item (document px): the rungs. */
  rungs: number[];
}

export interface Portal {
  key: number;
  /** The link's line boxes (document px). */
  rects: Rect[];
  hash: string;
  target: Element;
}

export interface ScanResult {
  colliders: Collider[];
  elements: Element[];
  roles: Role[];
  ladders: Ladder[];
  portals: Portal[];
  lineHeights: number[];
  textNodes: Text[];
  goalKey: number;
  pageWidth: number;
  pageHeight: number;
  /** Full boxes of blocks (role box or solid, media backdrops too): their sides are walls. */
  blocks: (Rect & { key: number })[];
  /** Top of the floor: the bottom of `root` (the page bottom for <body>). */
  floorY: number;
  /** Boxes of [data-penguin="ignore"] elements (document px): no ledge over them. */
  ignored: Rect[];
}

const SOLID_TAGS = new Set([
  'button', 'input', 'textarea', 'select', 'img', 'video', 'canvas', 'iframe',
  'svg', 'object', 'embed', 'meter', 'progress',
]);
/**
 * Media: solid when small (icons, thumbnails). A tall one, or one with content
 * drawn over it (hero image with its title on top), would trap the penguin or
 * hide the level: it becomes a backdrop with a one-way top edge instead.
 */
const MEDIA_TAGS = new Set(['img', 'video', 'canvas', 'iframe', 'svg', 'object', 'embed']);
/** Tallest media kept solid, in line-heights of the page's text. */
const MEDIA_SOLID_LINES = 4;
const SKIP_TAGS = new Set(['script', 'style', 'noscript', 'template', 'head', 'link', 'meta']);
const NO_BOX_TAGS = new Set(['html', 'body', 'main']);
const MIN_BOX_WIDTH = 24;
/** Priority when an element plays several roles. */
const ROLE_RANK: Record<Role, number> = { text: 0, box: 1, portal: 2, ladder: 3, solid: 4 };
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

  const roles: Role[] = [];
  const setRole = (key: number, role: Role): void => {
    const cur = roles[key];
    if (cur === undefined || ROLE_RANK[role] > ROLE_RANK[cur]) roles[key] = role;
  };
  const ladders: Ladder[] = [];
  const portals: Portal[] = [];
  const rejected = new Set<Element>();
  const ignored: Rect[] = [];
  const blocks: (Rect & { key: number })[] = [];
  const addBlock = (r: DOMRect, key: number): void => {
    blocks.push({ key, x: r.left + sx, y: r.top + sy, w: r.width, h: r.height });
  };

  const colliders: Collider[] = [];
  let nextId = 0;
  const addCollider = (r: DOMRect, kind: Collider['kind'], key: number, h = r.height): void => {
    colliders.push({ id: nextId++, kind, key, x: r.left + sx, y: r.top + sy, w: r.width, h });
  };

  const solidEls = new Set<Node>();
  /** Media made solid by their tag only (not by data-penguin="solid"). */
  const mediaKeys = new Set<number>();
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
      if (el.getAttribute('data-penguin') === 'ignore') {
        rejected.add(el);
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) ignored.push({ x: r.left + sx, y: r.top + sy, w: r.width, h: r.height });
        return NodeFilter.FILTER_REJECT;
      }
      const s = style(el);
      if (s.display === 'none' || s.position === 'fixed' || s.position === 'sticky') {
        rejected.add(el);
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
      // Visually hidden text (e.g. .sr-only, a closed <details>) must not
      // become invisible platforms.
      if (blockRect.width <= 1 || blockRect.height <= 1 || !isRendered(parent)) continue;
      range.selectNodeContents(text);
      const key = keyOf(block);
      setRole(key, 'text');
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
    if (s.visibility !== 'visible' || !isRendered(el)) continue;

    if (solidEls.has(el)) {
      const r = el.getBoundingClientRect();
      if (r.width >= 4 && r.height >= 4) {
        const key = keyOf(el);
        addCollider(r, 'solid', key);
        addBlock(r, key);
        setRole(key, 'solid');
        if (MEDIA_TAGS.has(el.localName) && el.getAttribute('data-penguin') !== 'solid') mediaKeys.add(key);
      }
      continue;
    }

    if (!NO_BOX_TAGS.has(el.localName) && !s.display.startsWith('inline') && hasVisibleBox(s)) {
      const r = el.getBoundingClientRect();
      if (r.width >= MIN_BOX_WIDTH && r.height >= 6) {
        const key = keyOf(el);
        addCollider(r, 'platform', key, Math.min(r.height, BOX_PLATFORM_HEIGHT));
        addBlock(r, key);
        setRole(key, 'box');
      }
    }

    const ladder = readLadder(el, s, sx, sy);
    if (ladder) {
      const key = keyOf(el);
      ladders.push({ ...ladder, key });
      setRole(key, 'ladder');
    }

    if (el.localName === 'a') {
      const portal = readPortal(el as HTMLAnchorElement, root, sx, sy);
      if (portal) {
        const key = keyOf(el);
        portals.push({ ...portal, key });
        setRole(key, 'portal');
      }
    }
  }
  // Portals into a skipped part of the page (sticky header, hidden, ignored) lead nowhere.
  const live = portals.filter((p) => ![...rejected].some((r) => r.contains(p.target)));
  portals.length = 0;
  portals.push(...live);
  range.detach();

  const merged = mergeLines(lines);
  for (const line of merged) {
    colliders.push({ id: nextId++, kind: 'platform', key: line.key, x: line.x, y: line.y, w: line.w, h: line.h });
  }

  // Line-height of every text block, for the penguin's size.
  for (const key of new Set(lines.map((l) => l.key))) {
    const s = style(elements[key]!);
    lineHeights.push(parseLineHeight(s.lineHeight, s.fontSize));
  }

  // Tall media, or media with text drawn over them, become backdrops.
  const maxMedia = MEDIA_SOLID_LINES * (lineHeights.length ? median(lineHeights) : 24);
  for (const c of colliders) {
    if (c.kind !== 'solid' || !mediaKeys.has(c.key)) continue;
    if (c.h > maxMedia || merged.some((l) => overlaps(c, l))) {
      c.kind = 'platform';
      c.h = Math.min(c.h, BOX_PLATFORM_HEIGHT);
      roles[c.key] = 'box';
    }
  }

  const doc = document.documentElement;
  const pageWidth = Math.max(doc.scrollWidth, doc.clientWidth);
  const pageHeight = Math.max(doc.scrollHeight, doc.clientHeight);
  // Floor under the level (the page, or `root` only) and walls on both sides.
  const wholePage = root === document.body || root === doc;
  const floorY = wholePage ? pageHeight : Math.min(pageHeight, Math.ceil(root.getBoundingClientRect().bottom + sy));
  colliders.push(
    { id: nextId++, kind: 'solid', key: KEY_BOUNDS, x: -1000, y: floorY, w: pageWidth + 2000, h: 1000 },
    { id: nextId++, kind: 'solid', key: KEY_BOUNDS, x: -1000, y: -10000, w: 1000, h: pageHeight + 20000 },
    { id: nextId++, kind: 'solid', key: KEY_BOUNDS, x: pageWidth, y: -10000, w: 1000, h: pageHeight + 20000 },
  );

  return {
    colliders,
    elements,
    roles,
    ladders,
    portals,
    lineHeights,
    textNodes,
    goalKey: findGoalKey(root, keyIndex, colliders),
    pageWidth,
    pageHeight,
    floorY,
    ignored,
    blocks,
  };
}

/**
 * False for content the browser does not render although it has boxes: inside
 * a closed <details>, under content-visibility: hidden. Browsers without
 * checkVisibility() keep the older checks only.
 */
function isRendered(el: Element): boolean {
  return typeof el.checkVisibility === 'function' ? el.checkVisibility({ contentVisibilityAuto: false }) : true;
}

/** A list with 2+ visible items, or [data-penguin="ladder"], as a ladder. */
function readLadder(el: Element, s: CSSStyleDeclaration, sx: number, sy: number): Omit<Ladder, 'key'> | null {
  const marked = el.getAttribute('data-penguin') === 'ladder';
  if (!marked && el.localName !== 'ul' && el.localName !== 'ol') return null;
  const r = el.getBoundingClientRect();
  if (r.width < 8 || r.height < 8) return null;
  const items = marked ? [...el.children] : [...el.children].filter((c) => c.localName === 'li');
  const rungs = items
    .map((c) => c.getBoundingClientRect())
    .filter((cr) => cr.height > 0)
    .map((cr) => cr.top + sy);
  if (!marked && rungs.length < 2) return null;
  return {
    x: r.left + sx,
    y: r.top + sy,
    w: r.width,
    h: r.height,
    padLeft: parseFloat(s.paddingLeft) || 0,
    rungs,
  };
}

/** <a href="#id"> whose target exists, is visible and is inside the level. */
function readPortal(a: HTMLAnchorElement, root: Element, sx: number, sy: number): Omit<Portal, 'key'> | null {
  const href = a.getAttribute('href') ?? '';
  if (!href.startsWith('#') || href.length < 2) return null;
  let id: string;
  try {
    id = decodeURIComponent(href.slice(1));
  } catch {
    return null;
  }
  const target = document.getElementById(id);
  if (!target || target === a || target.contains(a) || !root.contains(target)) return null;
  const tr = target.getBoundingClientRect();
  if (tr.width === 0 && tr.height === 0) return null;
  const rects = [...a.getClientRects()]
    .filter((r) => r.width >= 2 && r.height >= 4)
    .map((r) => ({ x: r.left + sx, y: r.top + sy, w: r.width, h: r.height }));
  return rects.length ? { rects, hash: href, target } : null;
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
