import { HEIGHT_PER_LINE, MAX_HEIGHT, MIN_HEIGHT } from '../config';
import { clamp, median } from '../geom';

/** Fallback line-height (px) for pages without measurable text. */
const DEFAULT_LINE = 24;

/**
 * Computed line-height in px. `normal` is about 1.2 × font-size in browsers;
 * a unitless number is a multiple of font-size.
 */
export function parseLineHeight(lineHeight: string, fontSize: string): number {
  const fs = parseFloat(fontSize) || 16;
  if (lineHeight === 'normal' || lineHeight === '') return fs * 1.2;
  const v = parseFloat(lineHeight);
  if (!Number.isFinite(v)) return fs * 1.2;
  return lineHeight.endsWith('px') ? v : v * fs;
}

/**
 * Penguin height H (px) = 1.5 × median line-height of the level's text,
 * clamped to [24, 64]. See docs/DESIGN.md, amendment 4.
 */
export function penguinHeight(lineHeights: readonly number[]): number {
  const L = lineHeights.length > 0 ? median(lineHeights) : DEFAULT_LINE;
  return Math.round(clamp(HEIGHT_PER_LINE * L, MIN_HEIGHT, MAX_HEIGHT));
}
