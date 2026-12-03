import { tipText, type TipId } from './guide';
import { FISH_SVG, FLAG_SVG, PENGUIN_SVG } from './sprites';

/**
 * Centre-screen panels (French): story intro, pause menu with the help card,
 * and the win screen. Buttons work with touch, the mouse and Tab + Enter; on
 * a keyboard each action also has a key, shown on the button.
 */
export interface PanelAction {
  label: string;
  /** Key shown on the button, e.g. "Entrée"; empty for none. */
  key: string;
  primary?: boolean;
  run: () => void;
}

/** The three commands, then the extras, for a keyboard. */
const KEYS: [string[], string][] = [
  [['←', '→'], 'Se déplacer'],
  [['Espace'], 'Sauter. En l’air : battre des ailes. Contre un bloc : saut mural.'],
  [['E'], 'Agir : entrer dans un lien, ou picorer un mot.'],
];
const KEY_EXTRAS: [string[], string][] = [
  [['↑', '↓'], 'Monter une liste, descendre d’une ligne'],
  [['Échap'], 'Pause'],
  [['M'], 'Son'],
];
/** The same for the touch pad. */
const TOUCH: [string, string][] = [
  ['Stick', 'Se déplacer. Vers le haut ou le bas : monter une liste, descendre d’une ligne.'],
  ['Saut', 'Sauter. En l’air : battre des ailes. Contre un bloc : saut mural.'],
  ['Agir', 'Apparaît sur un lien (portail) ou près d’un mot (picorer).'],
];

/** Help card: the three commands for this device, plus the tips already seen. */
export function helpHtml(touch: boolean, tips: readonly TipId[]): string {
  const rows = touch
    ? TOUCH.map(([what, how]) => `<div><dt><span class="pad-chip">${what}</span></dt><dd>${how}</dd></div>`)
    : [...KEYS, ...KEY_EXTRAS].map(
        ([keys, what]) => `<div><dt>${keys.map((k) => `<kbd>${k}</kbd>`).join('')}</dt><dd>${what}</dd></div>`,
      );
  const tipList = tips.length
    ? `<h3>Astuces</h3><ul class="tips">${tips.map((t) => `<li>${tipText(t, touch)}</li>`).join('')}</ul>`
    : '';
  return `<dl class="controls">${rows.join('')}</dl>${tipList}`;
}

/** Goal reminder with the sprites, for the help card. */
export function goalHtml(fishTotal: number): string {
  return `
    <ol class="steps">
      <li><span class="step-icon">${FISH_SVG}</span><span>Mange les ${fishTotal} poissons cachés entre les mots.</span></li>
      <li><span class="step-icon">${PENGUIN_SVG}</span><span>Grimpe de ligne en ligne jusqu’au grand titre.</span></li>
      <li><span class="step-icon">${FLAG_SVG}</span><span>Pose-toi sur le titre pour planter le drapeau.</span></li>
    </ol>`;
}

export class Panels {
  private current: string | null = null;

  constructor(
    private readonly overlay: HTMLElement,
    /** Called on every button press (click sound). */
    private readonly onPress?: () => void,
  ) {}

  get open(): string | null {
    return this.current;
  }

  show(kind: string, title: string, bodyHtml: string, actions: PanelAction[]): void {
    const panel = document.createElement('div');
    panel.className = `panel panel-${kind}`;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-labelledby', 'pxe-panel-title');
    panel.innerHTML = `<h2 id="pxe-panel-title">${title}</h2>${bodyHtml}`;

    const row = document.createElement('div');
    row.className = 'actions';
    for (const a of actions) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = a.primary ? 'btn btn-primary' : 'btn';
      b.innerHTML = `<span>${a.label}</span>${a.key ? `<kbd>${a.key}</kbd>` : ''}`;
      b.addEventListener('click', () => {
        this.onPress?.();
        a.run();
      });
      row.append(b);
    }
    panel.append(row);

    this.overlay.replaceChildren(panel);
    this.overlay.hidden = false;
    this.overlay.dataset.kind = kind;
    this.current = kind;
  }

  hide(): void {
    this.overlay.hidden = true;
    this.overlay.replaceChildren();
    this.current = null;
    // Focus may be on a panel button that no longer exists.
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.id === 'penguin-exe-ui') active.blur();
  }
}
