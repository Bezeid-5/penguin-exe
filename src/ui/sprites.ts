/**
 * Inline SVG sprites, drawn for this project (no external assets, no licence
 * issues). "Sticker" style: flat colours with an ink outline, so they stay
 * readable on top of any web page. They scale with the element that holds them.
 */

const INK = '#14213D';

/** The penguin, facing right. Mint scarf = the game's accent colour. */
export const PENGUIN_SVG = `<svg viewBox="0 0 44 54" aria-hidden="true" focusable="false">
  <g stroke="${INK}" stroke-width="2.2" stroke-linejoin="round">
    <ellipse cx="14" cy="50" rx="6.5" ry="3" fill="#FF9F1C"/>
    <ellipse cx="30" cy="50" rx="6.5" ry="3" fill="#FF9F1C"/>
    <path d="M6 26C1 31 1 38 4 42C7 40 8 33 9 29Z" fill="#22355E"/>
    <path d="M38 26C43 31 43 38 40 42C37 40 36 33 35 29Z" fill="#22355E"/>
    <path d="M22 3C35 3 39 17 39 31C39 43 32 49 22 49C12 49 5 43 5 31C5 17 9 3 22 3Z" fill="#22355E"/>
    <path d="M22 17C31 17 33 26 33 33C33 41 28 45 22 45C16 45 11 41 11 33C11 26 13 17 22 17Z" fill="#FFFFFF"/>
    <path d="M8 22C16 25 28 25 36 22L36 27C28 30 16 30 8 27Z" fill="#6EE7B7"/>
    <path class="scarf-tail" d="M27 27L33 38L28 39L24 28Z" fill="#6EE7B7"/>
    <path d="M25 15L36 17.5L25 20.5Z" fill="#FF9F1C"/>
  </g>
  <g class="eyes">
    <circle cx="17" cy="11.5" r="3.6" fill="#fff"/>
    <circle cx="27" cy="11.5" r="3.9" fill="#fff"/>
    <circle cx="18.2" cy="12" r="1.9" fill="${INK}"/>
    <circle cx="28.4" cy="12" r="2.1" fill="${INK}"/>
    <circle cx="28.9" cy="11.2" r="0.7" fill="#fff"/>
  </g>
  <ellipse cx="13" cy="19" rx="2.2" ry="1.3" fill="#FF8FAB" opacity="0.8"/>
</svg>`;

export const FISH_SVG = `<svg viewBox="0 0 34 22" aria-hidden="true" focusable="false">
  <g stroke="${INK}" stroke-width="2" stroke-linejoin="round" paint-order="stroke">
    <path d="M3 11L11 4V18Z" fill="#FF7A00"/>
    <ellipse cx="20" cy="11" rx="12" ry="8" fill="#FF9F1C"/>
  </g>
  <path d="M15 5Q19 11 15 17" stroke="#FF7A00" stroke-width="1.8" fill="none"/>
  <circle cx="25.5" cy="9.5" r="1.8" fill="${INK}"/>
</svg>`;

export const FLAG_SVG = `<svg viewBox="0 0 32 52" aria-hidden="true" focusable="false">
  <g stroke="${INK}" stroke-width="2.2" stroke-linejoin="round">
    <rect x="3" y="3" width="4" height="46" rx="2" fill="#E8EEF6"/>
    <path d="M7 5H29L23 13.5L29 22H7Z" fill="#6EE7B7"/>
    <ellipse cx="5" cy="49" rx="5" ry="2.2" fill="#D6F1FF"/>
  </g>
  <path d="M15 9.5L17 13.5L15 17.5M12.5 13.5H19.5" stroke="${INK}" stroke-width="1.8" fill="none" stroke-linecap="round"/>
</svg>`;

/** Arrow used by the compass, pointing right; rotated in CSS. */
export const ARROW_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
  <path d="M4 9H13V4L21 12L13 20V15H4Z" fill="#FFFFFF" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
</svg>`;
