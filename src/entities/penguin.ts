import { PHYS } from '../config';
import { PENGUIN_SVG } from '../ui/sprites';

export type Anim = 'idle' | 'walk' | 'jump' | 'fall' | 'climb' | 'hang' | 'peck' | 'flap' | 'cling' | 'joy';

/** The penguin's sprite in the game layer. Physics lives in the Game. */
export class PenguinSprite {
  readonly el: HTMLElement;
  private readonly sprite: HTMLElement;
  private anim: Anim | '' = '';
  private facing = 0;

  constructor(container: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'penguin';
    this.sprite = document.createElement('div');
    this.sprite.className = 'sprite';
    this.sprite.innerHTML = PENGUIN_SVG;
    this.el.append(this.sprite);
    container.append(this.el);
  }

  setHeight(H: number): void {
    this.el.style.width = `${Math.round(H * PHYS.aspect)}px`;
    this.el.style.height = `${H}px`;
  }

  /** x, y: top-left of the sprite in document px. */
  draw(x: number, y: number, facing: 1 | -1, anim: Anim): void {
    this.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    if (facing !== this.facing) {
      this.facing = facing;
      this.sprite.style.transform = facing < 0 ? 'scaleX(-1)' : '';
    }
    if (anim !== this.anim) {
      this.anim = anim;
      this.el.dataset.anim = anim;
    }
  }
}
