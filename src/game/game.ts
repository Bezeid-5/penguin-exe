import { FISH_COUNT, jumpVelocity, PHYS, REACH_SAFETY, REACH_SIDE } from '../config';
import type { Input } from '../core/input';
import { PenguinSprite, type Anim } from '../entities/penguin';
import type { Rect } from '../geom';
import { FishSchool } from '../mechanics/fish';
import { Freeze } from '../mechanics/freeze';
import { KEY_BOUNDS, KEY_LEDGE, moveBody, type Body, type Collider } from '../physics/collide';
import { formatTime, Hud } from '../ui/hud';
import type { Layer } from '../ui/layer';
import { FLAG_SVG } from '../ui/sprites';
import { buildLedges } from '../world/reach';
import { scanPage, type ScanResult } from '../world/scanner';
import { penguinHeight } from '../world/sizing';
import { LayoutWatcher } from '../world/watcher';

export type GameState = 'running' | 'paused' | 'won';

export interface GameOptions {
  root: Element;
  onQuit: () => void;
}

/**
 * One game session on one page: scans the page, runs the penguin's physics,
 * and draws everything in the game layer.
 *
 * Goal: collect every fish hidden in the text, then plant the flag on the goal
 * (the page's <h1> or [data-penguin="goal"]). Every element landed on freezes.
 */
export class Game {
  state: GameState = 'running';

  private scan!: ScanResult;
  private colliders: Collider[] = [];
  private H = 36;

  private readonly body: Body = { x: 0, y: 0, w: 0, h: 0, vx: 0, vy: 0 };
  private readonly prev = { x: 0, y: 0 };
  private ground: Collider | null = null;
  private facing: 1 | -1 = 1;
  private coyote = 0;
  private jumpBuffer = 0;
  private readonly dropIgnore = new Set<number>();
  private dropTimer = 0;
  private seconds = 0;
  private flagReady = false;
  /** Viewport width at the last scan: a change means the text reflowed. */
  private viewWidth = 0;

  private readonly penguin: PenguinSprite;
  private readonly fish: FishSchool;
  private readonly freeze: Freeze;
  private readonly hud: Hud;
  private readonly ledgeLayer: HTMLElement;
  private readonly flag: HTMLElement;
  private readonly watcher: LayoutWatcher;
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private readonly layer: Layer,
    private readonly input: Input,
    private readonly options: GameOptions,
  ) {
    // Draw order: ice, ledges, flag, fish, penguin.
    this.freeze = new Freeze(layer.addWorldLayer('ice-layer'));
    this.ledgeLayer = layer.addWorldLayer('ledge-layer');
    const flagLayer = layer.addWorldLayer('flag-layer');
    this.flag = document.createElement('div');
    this.flag.className = 'flag';
    this.flag.innerHTML = FLAG_SVG;
    flagLayer.append(this.flag);
    this.fish = new FishSchool(layer.addWorldLayer('fish-layer'));
    this.penguin = new PenguinSprite(layer.addWorldLayer('penguin-layer'));
    this.hud = new Hud(layer.hud);

    this.rescan();
    this.reset();
    this.watcher = new LayoutWatcher(options.root, (n) => layer.owns(n), () => this.rescan());
  }

  destroy(): void {
    this.watcher.disconnect();
  }

  // ---------------------------------------------------------------- state

  reset(): void {
    this.freeze.reset();
    this.fish.place(this.scan.textNodes, FISH_COUNT, this.goalElement(), this.H);
    this.freeze.render(this.colliders);
    this.seconds = 0;
    this.flagReady = false;
    this.spawn();
    this.layer.overlay.hidden = true;
    this.layer.overlay.replaceChildren();
    this.setState('running');
    this.updateFlag();
    this.layer.announce(
      `Le pingouin a pris la page ! Trouve les ${this.fish.total} poissons cachés dans le texte, puis plante le drapeau sur le titre.`,
    );
  }

  setState(state: GameState): void {
    this.state = state;
    this.layer.host.dataset.state = state;
    this.syncHud();
    document.dispatchEvent(new CustomEvent('penguin-exe:state', { detail: state }));
  }

  private spawn(): void {
    const goal = this.goalLines()[0];
    const x = goal ? goal.x + Math.min(goal.w * 0.15, 80) : window.scrollX + 40;
    const y = (goal ? goal.y : window.scrollY + 100) - this.H * 3;
    this.body.x = x;
    this.body.y = y;
    this.body.vx = 0;
    this.body.vy = 0;
    this.prev.x = x;
    this.prev.y = y;
    this.ground = null;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.facing = 1;
    this.camera(true);
  }

  // ---------------------------------------------------------------- world

  /** Re-reads the page (start, resize, DOM change) and rebuilds the level. */
  private rescan(): void {
    const width = document.documentElement.clientWidth;
    const reflowed = this.viewWidth !== 0 && width !== this.viewWidth;
    this.viewWidth = width;
    const scan = scanPage(this.options.root);
    this.scan = scan;
    this.setSize(penguinHeight(scan.lineHeights));

    const goalTop = Math.min(...this.goalLinesFrom(scan.colliders, scan.goalKey).map((c) => c.y), scan.pageHeight);
    const goalLine = this.goalLinesFrom(scan.colliders, scan.goalKey)[0];
    const tops: Rect[] = scan.colliders
      .filter((c) => c.key !== KEY_BOUNDS || c.y === scan.pageHeight) // keep the floor, drop the side walls
      .map((c) => ({ x: Math.max(0, c.x), y: c.y, w: Math.min(c.w, scan.pageWidth), h: 4 }));
    const ledges = buildLedges(tops, goalTop, {
      maxUp: PHYS.jumpHeight * this.H * REACH_SAFETY,
      maxSide: REACH_SIDE * this.H,
      ledgeWidth: Math.round(this.H * 2.2),
      ledgeHeight: Math.max(6, Math.round(this.H * 0.22)),
      targetX: goalLine ? goalLine.x + goalLine.w / 2 : scan.pageWidth / 2,
      pageWidth: scan.pageWidth,
    });

    let id = scan.colliders.length;
    this.colliders = [
      ...scan.colliders,
      ...ledges.map((l): Collider => ({ ...l, id: id++, kind: 'platform', key: KEY_LEDGE })),
    ];
    this.ground = null;
    this.drawLedges(ledges);
    this.freeze.setEligible(this.colliders);
    this.freeze.render(this.colliders);
    this.fish.layout(scan.textNodes, this.goalElement(), this.H);
    this.updateFlag();

    this.layer.host.dataset.colliders = String(this.colliders.length);
    this.layer.host.dataset.ledges = String(ledges.length);
    this.layer.host.dataset.size = String(this.H);

    // The text reflowed (new width): the old position means nothing in the
    // new layout, so the penguin comes back above the goal. Score is kept.
    if (reflowed && this.state !== 'won') this.spawn();
  }

  private setSize(H: number): void {
    const w = H * PHYS.aspect * (1 - 2 * PHYS.hitboxInset);
    if (this.body.h) this.body.y += this.body.h - H; // keep the feet in place
    this.body.w = w;
    this.body.h = H;
    this.H = H;
    this.penguin.setHeight(H);
  }

  private goalElement(): Element | undefined {
    return this.scan.elements[this.scan.goalKey];
  }

  private goalLines(): Collider[] {
    return this.goalLinesFrom(this.colliders, this.scan.goalKey);
  }

  private goalLinesFrom(colliders: readonly Collider[], key: number): Collider[] {
    return colliders.filter((c) => c.key === key && key >= 0).sort((a, b) => a.y - b.y || a.x - b.x);
  }

  private drawLedges(ledges: readonly Rect[]): void {
    this.ledgeLayer.replaceChildren(
      ...ledges.map((l) => {
        const el = document.createElement('div');
        el.className = 'ledge';
        el.style.transform = `translate3d(${l.x}px, ${l.y}px, 0)`;
        el.style.width = `${l.w}px`;
        el.style.height = `${l.h}px`;
        return el;
      }),
    );
  }

  private updateFlag(): void {
    const line = this.goalLines()[0];
    if (!line) {
      this.flag.hidden = true;
      return;
    }
    const h = Math.round(this.H * 1.3);
    const w = Math.round(h * 0.6);
    this.flag.hidden = false;
    this.flag.style.width = `${w}px`;
    this.flag.style.height = `${h}px`;
    const x = line.x + line.w - w * 0.2;
    this.flag.style.transform = `translate3d(${x}px, ${line.y - h}px, 0)`;
    this.flag.dataset.ready = String(this.flagReady);
    this.flag.dataset.planted = String(this.state === 'won');
  }

  // ---------------------------------------------------------------- loop

  update(dt: number): void {
    const input = this.input;
    if (input.wasPressed('restart')) {
      this.reset();
      return;
    }
    if (input.wasPressed('pause') && this.state !== 'won') {
      this.setState(this.state === 'paused' ? 'running' : 'paused');
      this.layer.announce(this.state === 'paused' ? 'Jeu en pause.' : 'Reprise du jeu.');
    }
    if (this.state !== 'running') return;

    this.seconds += dt;
    const H = this.H;
    const b = this.body;
    this.prev.x = b.x;
    this.prev.y = b.y;

    // Horizontal movement.
    const dir = (input.isDown('right') ? 1 : 0) - (input.isDown('left') ? 1 : 0);
    if (dir !== 0) {
      this.facing = dir > 0 ? 1 : -1;
      const accel = (this.ground ? PHYS.groundAccel : PHYS.airAccel) * H;
      // Turning around counts as braking too.
      const boost = Math.sign(b.vx) === -dir ? 2 : 1;
      b.vx = clampAbs(b.vx + dir * accel * boost * dt, PHYS.maxSpeed * H);
    } else {
      let decel = (this.ground ? PHYS.groundDecel : PHYS.airDecel) * H;
      if (this.ground && this.freeze.isFrozen(this.ground.key)) decel *= PHYS.iceDecelFactor;
      b.vx = Math.sign(b.vx) * Math.max(0, Math.abs(b.vx) - decel * dt);
    }

    // Jump: buffer + coyote time.
    const jumpHeld = input.isDown('jump') || input.isDown('up');
    if (input.wasPressed('jump') || input.wasPressed('up')) this.jumpBuffer = PHYS.jumpBuffer;
    else this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    this.coyote = this.ground ? PHYS.coyoteTime : Math.max(0, this.coyote - dt);
    if (this.jumpBuffer > 0 && this.coyote > 0) {
      b.vy = -jumpVelocity(H);
      this.jumpBuffer = 0;
      this.coyote = 0;
      this.ground = null;
    }

    // Drop through a one-way platform.
    if (input.wasPressed('down') && this.ground?.kind === 'platform') {
      this.dropIgnore.add(this.ground.id);
      this.dropTimer = PHYS.dropThroughTime;
      this.ground = null;
    }
    if (this.dropTimer > 0) {
      this.dropTimer -= dt;
      if (this.dropTimer <= 0) this.dropIgnore.clear();
    }

    // Gravity; stronger while rising with the key released (short hop).
    const g = PHYS.gravity * H * (b.vy < 0 && !jumpHeld ? PHYS.jumpCutGravity : 1);
    b.vy = Math.min(b.vy + g * dt, PHYS.maxFall * H);

    const res = moveBody(b, dt, this.colliders, this.dropIgnore);
    this.ground = res.ground;

    if (this.ground && this.freeze.freeze(this.ground.key)) {
      this.freeze.render(this.colliders);
    }

    // Fish.
    if (this.fish.collect(this.spriteRect()) > 0) {
      if (this.fish.collected === this.fish.total && !this.flagReady) {
        this.flagReady = true;
        this.updateFlag();
        this.layer.announce('Tous les poissons sont trouvés ! Plante le drapeau sur le titre.');
      }
    }

    // Win: every fish found, standing on the goal.
    if (this.flagReady && this.ground && this.ground.key === this.scan.goalKey) this.win();

    // Safety net: never lost below the page.
    if (b.y > this.scan.pageHeight + 2000) this.spawn();

    this.syncHud();
  }

  render(alpha: number): void {
    const x = this.prev.x + (this.body.x - this.prev.x) * alpha;
    const y = this.prev.y + (this.body.y - this.prev.y) * alpha;
    const inset = this.H * PHYS.aspect * PHYS.hitboxInset;
    let anim: Anim = 'idle';
    if (!this.ground) anim = this.body.vy < 0 ? 'jump' : 'fall';
    else if (Math.abs(this.body.vx) > this.H * 0.5) anim = 'walk';
    this.penguin.draw(x - inset, y, this.facing, anim);
    if (this.state === 'running') this.camera(false);
  }

  /** Scrolls the page so the penguin stays inside a band of the viewport. */
  private camera(snap: boolean): void {
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const cx = this.body.x + this.body.w / 2;
    const cy = this.body.y + this.H / 2;
    const maxTop = Math.max(0, this.scan.pageHeight - vh);
    const maxLeft = Math.max(0, this.scan.pageWidth - vw);

    let top = window.scrollY;
    if (snap) top = cy - vh * 0.45;
    else if (cy - top < vh * 0.3) top = cy - vh * 0.3;
    else if (cy - top > vh * 0.65) top = cy - vh * 0.65;
    top = Math.min(maxTop, Math.max(0, top));

    let left = window.scrollX;
    if (snap) left = cx - vw / 2;
    else if (cx - left < vw * 0.25) left = cx - vw * 0.25;
    else if (cx - left > vw * 0.75) left = cx - vw * 0.75;
    left = Math.min(maxLeft, Math.max(0, left));

    const k = snap || this.reducedMotion ? 1 : 0.2;
    const nt = window.scrollY + (top - window.scrollY) * k;
    const nl = window.scrollX + (left - window.scrollX) * k;
    if (Math.abs(nt - window.scrollY) >= 0.5 || Math.abs(nl - window.scrollX) >= 0.5) {
      window.scrollTo({ top: nt, left: nl, behavior: 'instant' });
    }
  }

  private spriteRect(): Rect {
    const inset = this.H * PHYS.aspect * PHYS.hitboxInset;
    return { x: this.body.x - inset, y: this.body.y, w: this.H * PHYS.aspect, h: this.H };
  }

  private win(): void {
    this.setState('won');
    this.updateFlag();
    // Show the planted flag: the camera stops following once the game is won.
    this.camera(true);
    const time = formatTime(this.seconds);
    const pct = this.freeze.percent;
    const panel = document.createElement('div');
    panel.className = 'panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-labelledby', 'pxe-win-title');
    panel.innerHTML = `
      <h2 id="pxe-win-title">🏁 Page conquise !</h2>
      <p>Tous les poissons sont trouvés et le drapeau flotte sur le titre.</p>
      <p class="stats"><span>⏱ ${time}</span><span>❄️ ${pct} % de la page gelée</span></p>
      <div class="actions">
        <button type="button" data-action="restart">Rejouer (R)</button>
        <button type="button" data-action="quit" class="secondary">Quitter (P)</button>
      </div>`;
    panel.querySelector('[data-action="restart"]')?.addEventListener('click', () => this.reset());
    panel.querySelector('[data-action="quit"]')?.addEventListener('click', () => this.options.onQuit());
    this.layer.overlay.replaceChildren(panel);
    this.layer.overlay.hidden = false;
    this.layer.announce(`Page conquise en ${time}, ${pct} % de la page gelée. R pour rejouer, P pour quitter.`);
  }

  private syncHud(): void {
    this.hud.update({
      fish: this.fish.collected,
      fishTotal: this.fish.total,
      takeover: this.freeze.percent,
      seconds: this.seconds,
      paused: this.state === 'paused',
    });
    const host = this.layer.host.dataset;
    host.fish = `${this.fish.collected}/${this.fish.total}`;
    host.takeover = String(this.freeze.percent);
  }
}

function clampAbs(v: number, max: number): number {
  return Math.max(-max, Math.min(max, v));
}
