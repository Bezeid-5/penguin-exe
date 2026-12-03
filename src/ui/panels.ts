import { FISH_SVG, FLAG_SVG, PENGUIN_SVG } from './sprites';

/**
 * Centre-screen panels (French): start screen with the rules, help, pause and
 * win. Buttons work with the mouse and with Tab + Enter; each action also has
 * a key, shown on the button.
 */
export interface PanelAction {
  label: string;
  /** Key shown on the button, e.g. "Entrée". */
  key: string;
  primary?: boolean;
  run: () => void;
}

const CONTROLS: [string[], string][] = [
  [['←', '→'], 'Se déplacer'],
  [['Espace'], 'Sauter (maintenir pour sauter plus haut)'],
  [['Espace'], 'En l’air : battre des ailes, une fois'],
  [['Espace'], 'Contre le bord d’un bloc : saut mural'],
  [['↓'], 'Descendre à travers une ligne'],
  [['↑'], 'Grimper le long d’une liste'],
  [['E'], 'Entrer dans un lien'],
  [['F'], 'Picorer un mot'],
  [['X'], 'Voir la page en rayons X'],
  [['Échap'], 'Pause'],
];

export function rulesHtml(fishTotal: number): string {
  const controls = CONTROLS.map(
    ([keys, what]) => `<div><dt>${keys.map((k) => `<kbd>${k}</kbd>`).join('')}</dt><dd>${what}</dd></div>`,
  ).join('');
  return `
    <ol class="steps">
      <li><span class="step-icon">${FISH_SVG}</span><span>Trouve les ${fishTotal} poissons cachés entre les mots.</span></li>
      <li><span class="step-icon">${PENGUIN_SVG}</span><span>Grimpe de ligne en ligne jusqu’au grand titre, en haut de la page.</span></li>
      <li><span class="step-icon">${FLAG_SVG}</span><span>Pose-toi sur le titre pour planter le drapeau.</span></li>
    </ol>
    <dl class="controls">${controls}</dl>`;
}

export class Panels {
  private current: string | null = null;

  constructor(private readonly overlay: HTMLElement) {}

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
      b.innerHTML = `<span>${a.label}</span><kbd>${a.key}</kbd>`;
      b.addEventListener('click', () => a.run());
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
