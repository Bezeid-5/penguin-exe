/**
 * Inline SVG sprites, drawn for this project (no external assets, no licence
 * issues). They scale with the element that holds them.
 */

/** The penguin, facing right. Blue scarf = the "exe" in penguin-exe. */
export const PENGUIN_SVG = `<svg viewBox="0 0 40 50" aria-hidden="true" focusable="false">
  <ellipse cx="13" cy="47.5" rx="6" ry="2.5" fill="#f4a261"/>
  <ellipse cx="27" cy="47.5" rx="6" ry="2.5" fill="#f4a261"/>
  <ellipse cx="5" cy="30" rx="3" ry="9" fill="#13293d" transform="rotate(15 5 30)"/>
  <ellipse cx="35" cy="30" rx="3" ry="9" fill="#13293d" transform="rotate(-15 35 30)"/>
  <path d="M20 2C33 2 37 16 37 30C37 42 30 47 20 47C10 47 3 42 3 30C3 16 7 2 20 2Z" fill="#0b1d2e"/>
  <path d="M20 15C29 15 31 24 31 32C31 40 26 44 20 44C14 44 9 40 9 32C9 24 11 15 20 15Z" fill="#f8fbff"/>
  <rect x="7" y="20.5" width="26" height="3.4" rx="1.7" fill="#4cc9f0"/>
  <rect x="25" y="22" width="3.4" height="8" rx="1.5" fill="#4cc9f0"/>
  <circle cx="16" cy="11" r="2.8" fill="#fff"/>
  <circle cx="25" cy="11" r="3.1" fill="#fff"/>
  <circle cx="17" cy="11.3" r="1.4" fill="#0b1d2e"/>
  <circle cx="26.2" cy="11.3" r="1.6" fill="#0b1d2e"/>
  <path d="M23 15L34 17L23 19.4Z" fill="#ffb703"/>
</svg>`;

export const FISH_SVG = `<svg viewBox="0 0 30 20" aria-hidden="true" focusable="false">
  <path d="M2 10L9 3V17Z" fill="#ff8c42"/>
  <ellipse cx="18" cy="10" rx="11" ry="7" fill="#ffb703"/>
  <path d="M14 4Q18 10 14 16" stroke="#ff8c42" stroke-width="1.6" fill="none"/>
  <circle cx="23" cy="8.5" r="1.7" fill="#0b1d2e"/>
</svg>`;

export const FLAG_SVG = `<svg viewBox="0 0 30 50" aria-hidden="true" focusable="false">
  <rect x="3" y="2" width="3" height="46" rx="1.5" fill="#4a5d70"/>
  <path d="M6 4H28L22 12L28 20H6Z" fill="#4cc9f0"/>
  <path d="M14 8L16 12L14 16M12 12H18" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round"/>
</svg>`;
