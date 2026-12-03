import { readPref, writePref } from '../core/storage';

/**
 * The guide (French): the player learns by playing. On the first game, four
 * steps appear one at a time in a bubble next to the penguin, each done by
 * doing it (move, jump, eat a fish, climb to the title). Tips appear once,
 * when they are needed (first link, first list, first block side, stuck).
 * Texts name the keys or the touch buttons, depending on the device.
 *
 * Saved as `pxe-guide-done` once finished or skipped; "Revoir le guide" in
 * the pause menu starts it again.
 */
export type GuideStep = 'move' | 'jump' | 'fish' | 'climb';
export type GuideEvent = 'moved' | 'jumped' | 'fish' | 'allFish' | 'won';
export type TipId = 'link' | 'ladder' | 'wall' | 'stuck';

const STEPS: readonly GuideStep[] = ['move', 'jump', 'fish', 'climb'];
/** The event that completes each step. */
const DONE_BY: Record<GuideStep, GuideEvent> = { move: 'moved', jump: 'jumped', fish: 'fish', climb: 'allFish' };
const PREF = 'pxe-guide-done';

export function guideText(step: GuideStep, touch: boolean): string {
  switch (step) {
    case 'move':
      return touch ? 'Pose ton pouce à gauche et glisse pour bouger.' : 'Bouge avec ← →.';
    case 'jump':
      return touch
        ? 'Appuie sur Saut. En l’air, appuie encore : il bat des ailes !'
        : 'Saute avec Espace. En l’air, appuie encore : il bat des ailes !';
    case 'fish':
      return 'Mange un poisson caché dans le texte. S’il est hors de l’écran, une flèche le montre.';
    case 'climb':
      return 'Mange tous les poissons, puis monte jusqu’au grand titre pour planter ton drapeau.';
  }
}

export function tipText(id: TipId, touch: boolean): string {
  switch (id) {
    case 'link':
      return touch ? 'Un lien ! Appuie sur Portail pour t’y téléporter.' : 'Un lien ! Appuie sur E pour t’y téléporter.';
    case 'ladder':
      return touch ? 'Une liste, c’est une échelle : pousse le stick vers le haut.' : 'Une liste, c’est une échelle : monte avec ↑.';
    case 'wall':
      return 'Contre le bord d’un bloc, saute : tu grimpes !';
    case 'stuck':
      return 'Bloqué ? Les rebords de glace t’aident à monter.';
  }
}

export class Guide {
  private index = -1;
  private readonly tips = new Set<TipId>();

  get active(): boolean {
    return this.index >= 0;
  }

  get step(): GuideStep | null {
    return this.index >= 0 ? STEPS[this.index]! : null;
  }

  /** Starts the guide on a first game; `force` starts it again (pause menu). */
  start(force = false): void {
    if (!force && readPref(PREF) === '1') return;
    this.index = 0;
  }

  /** Ends the guide now and remembers it. */
  skip(): void {
    this.index = -1;
    writePref(PREF, '1');
  }

  /** Something happened in the game. Returns true if the current step was done. */
  on(e: GuideEvent): boolean {
    const step = this.step;
    if (!step) return false;
    if (e === 'won') {
      this.skip();
      return true;
    }
    if (DONE_BY[step] !== e) return false;
    if (this.index + 1 >= STEPS.length) this.skip();
    else this.index++;
    return true;
  }

  /** True the first time a tip is asked for in this game, false after. */
  tip(id: TipId): boolean {
    if (this.tips.has(id)) return false;
    this.tips.add(id);
    return true;
  }

  /** Tips already shown, in order (listed in the help card). */
  seenTips(): TipId[] {
    return [...this.tips];
  }
}

/**
 * The bubble next to the penguin (viewport px, in the UI layer, so it stays
 * above the page's own fixed headers). Read by screen readers via `announce`.
 */
export class Bubble {
  private readonly el: HTMLElement;
  private readonly text: HTMLElement;
  private readonly skipBtn: HTMLButtonElement;
  private hideAt = 0;

  constructor(container: HTMLElement, onSkip: () => void) {
    this.el = document.createElement('div');
    this.el.className = 'bubble';
    this.el.hidden = true;
    this.text = document.createElement('p');
    this.skipBtn = document.createElement('button');
    this.skipBtn.type = 'button';
    this.skipBtn.className = 'bubble-skip';
    this.skipBtn.textContent = 'Passer le guide';
    this.skipBtn.addEventListener('pointerdown', (e) => e.preventDefault());
    this.skipBtn.addEventListener('click', onSkip);
    this.el.append(this.text, this.skipBtn);
    container.append(this.el);
  }

  /**
   * Shows `text`. `kind`: 'guide' (stays until replaced, with "Passer le
   * guide"), 'tip' or 'say' (the penguin speaks; hides after `ms`).
   */
  show(text: string, kind: 'guide' | 'tip' | 'say', ms = 4000): void {
    this.text.textContent = text;
    this.el.dataset.kind = kind;
    this.skipBtn.hidden = kind !== 'guide';
    this.el.hidden = false;
    this.hideAt = kind === 'guide' ? Infinity : performance.now() + ms;
    // Restart the pop-in animation.
    this.el.classList.remove('pop');
    void this.el.offsetWidth;
    this.el.classList.add('pop');
  }

  /** Kind of message on screen, or null. */
  get kind(): string | null {
    return this.el.hidden ? null : (this.el.dataset.kind ?? null);
  }

  hide(): void {
    this.el.hidden = true;
  }

  /** Each frame: follow the penguin (viewport px of its head), hide when time is up. */
  place(x: number, y: number): void {
    if (this.el.hidden) return;
    if (performance.now() > this.hideAt) {
      this.hide();
      return;
    }
    const w = this.el.offsetWidth;
    const left = Math.min(Math.max(8, x - w / 2), window.innerWidth - w - 8);
    const above = y - this.el.offsetHeight - 14;
    const top = above < 60 ? y + 70 : above; // no room above: show it below the penguin
    this.el.style.transform = `translate3d(${left.toFixed(0)}px, ${top.toFixed(0)}px, 0)`;
    this.el.style.setProperty('--tail', `${Math.min(Math.max(16, x - left), w - 16).toFixed(0)}px`);
    this.el.dataset.below = String(above < 60);
  }
}
