import { FISH_COUNT, jumpVelocity, PHYS, REACH_SAFETY, REACH_SIDE } from '../config';
import type { Input } from '../core/input';
import { PenguinSprite, type Anim } from '../entities/penguin';
import { overlaps, type Rect } from '../geom';
import { FishSchool } from '../mechanics/fish';
import { Freeze } from '../mechanics/freeze';
import { Pecks } from '../mechanics/peck';
import { XRay, type XEntry, type XRole } from '../mechanics/xray';
import { KEY_BOUNDS, KEY_LEDGE, moveBody, type Body, type Collider } from '../physics/collide';
import { Compass } from '../ui/compass';
import { Fx } from '../ui/fx';
import { formatTime, Hud } from '../ui/hud';
import { Panels, rulesHtml } from '../ui/panels';
import { Toasts } from '../ui/toasts';
import type { Layer } from '../ui/layer';
import { FLAG_SVG } from '../ui/sprites';
import { buildLedges } from '../world/reach';
import { scanPage, type Ladder, type Portal, type ScanResult } from '../world/scanner';

/** A ladder's climbable column (document px). */
type LadderZone = Ladder;

/** A same-page link and where it leads (top-left of the penguin's sprite). */
interface PortalGate extends Portal {
  dest: { x: number; y: number };
}
import { penguinHeight } from '../world/sizing';
import { LayoutWatcher } from '../world/watcher';

/** `intro`: start screen with the rules, before the first move. */
export type GameState = 'intro' | 'running' | 'paused' | 'won';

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
  state: GameState = 'intro';

  private scan!: ScanResult;
  private colliders: Collider[] = [];
  private H = 36;

  private readonly body: Body = { x: 0, y: 0, w: 0, h: 0, vx: 0, vy: 0 };
  private readonly prev = { x: 0, y: 0 };
  private ground: Collider | null = null;
  private ladders: LadderZone[] = [];
  private climbing: LadderZone | null = null;
  private portals: PortalGate[] = [];
  private atPortal: PortalGate | null = null;
  private portalCooldown = 0;
  /** Every platform id: ignored while climbing. */
  private platformIds = new Set<number>();
  private facing: 1 | -1 = 1;
  private coyote = 0;
  private jumpBuffer = 0;
  private readonly dropIgnore = new Set<number>();
  private dropTimer = 0;
  private seconds = 0;
  private flagReady = false;
  /** Viewport width at the last scan: a change means the text reflowed. */
  private viewWidth = 0;
  private ledgeCount = -1;

  private readonly penguin: PenguinSprite;
  private readonly fish: FishSchool;
  private readonly freeze: Freeze;
  private readonly hud: Hud;
  private readonly ledgeLayer: HTMLElement;
  private readonly ladderLayer: HTMLElement;
  private readonly portalLayer: HTMLElement;
  private readonly portalHint: HTMLElement;
  private readonly fxLayer: HTMLElement;
  private readonly fx: Fx;
  private readonly panels: Panels;
  private readonly toasts: Toasts;
  private readonly compass: Compass;
  private readonly pecks: Pecks;
  /** Time left in the peck animation (s). */
  private peckTimer = 0;
  private readonly flag: HTMLElement;
  private readonly xray: XRay;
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
    this.ladderLayer = layer.addWorldLayer('ladder-layer');
    this.portalLayer = layer.addWorldLayer('portal-layer');
    const flagLayer = layer.addWorldLayer('flag-layer');
    this.flag = document.createElement('div');
    this.flag.className = 'flag';
    this.flag.innerHTML = FLAG_SVG;
    flagLayer.append(this.flag);
    // Peck marks: over the page's words, under the fish and the penguin.
    const peckLayer = layer.addWorldLayer('peck-layer');
    this.fish = new FishSchool(layer.addWorldLayer('fish-layer'));
    this.penguin = new PenguinSprite(layer.addWorldLayer('penguin-layer'));
    this.fxLayer = layer.addWorldLayer('fx-layer');
    this.portalHint = document.createElement('div');
    this.portalHint.className = 'portal-hint';
    this.portalHint.hidden = true;
    this.fxLayer.append(this.portalHint);
    this.xray = new XRay(layer.addWorldLayer('xray-layer'));
    this.fx = new Fx(this.fxLayer);
    this.pecks = new Pecks(peckLayer, this.fx);
    this.hud = new Hud(layer.hud);
    this.panels = new Panels(layer.overlay);
    this.toasts = new Toasts(layer.toasts, (m) => layer.announce(m));
    this.compass = new Compass(layer.compass);

    this.rescan();
    this.reset(true);
    this.watcher = new LayoutWatcher(options.root, (n) => layer.owns(n), () => this.rescan());
  }

  destroy(): void {
    this.watcher.disconnect();
  }

  // ---------------------------------------------------------------- state

  /** New game. `intro`: show the start screen first (first launch only). */
  reset(intro = false): void {
    this.freeze.reset();
    this.pecks.clear();
    this.fish.place(this.scan.textNodes, FISH_COUNT, this.goalElement(), this.H);
    this.freeze.render(this.colliders);
    this.seconds = 0;
    this.flagReady = false;
    this.spawn();
    this.toasts.clear();
    this.compass.hide();
    if (intro) {
      this.showIntro();
    } else {
      this.panels.hide();
      this.setState('running');
      this.toasts.show('C’est reparti, depuis le bas de la page.');
    }
    this.updateFlag();
  }

  // ---------------------------------------------------------------- panels

  private showIntro(): void {
    this.setState('intro');
    this.panels.show('intro', 'Le pingouin a pris la page', rulesHtml(this.fish.total), [
      { label: 'Jouer', key: 'Entrée', primary: true, run: () => this.resume() },
      { label: 'Quitter', key: 'P', run: () => this.options.onQuit() },
    ]);
    this.layer.announce(
      `Le pingouin a pris la page. Trouve les ${this.fish.total} poissons cachés dans le texte, puis grimpe jusqu’au titre pour planter le drapeau. Entrée pour jouer.`,
    );
  }

  private showPause(help: boolean): void {
    this.setState('paused');
    if (help) {
      this.panels.show('help', 'Comment jouer', rulesHtml(this.fish.total), [
        { label: 'Reprendre', key: 'Entrée', primary: true, run: () => this.resume() },
      ]);
    } else {
      this.panels.show('pause', 'Pause', '<p class="lead">Le pingouin attend sur la page.</p>', [
        { label: 'Reprendre', key: 'Échap', primary: true, run: () => this.resume() },
        { label: 'Recommencer', key: 'R', run: () => this.reset() },
        { label: 'Aide', key: 'H', run: () => this.showPause(true) },
        { label: 'Quitter', key: 'P', run: () => this.options.onQuit() },
      ]);
    }
    this.layer.announce(help ? 'Aide. Entrée pour reprendre.' : 'Jeu en pause. Échap pour reprendre.');
  }

  private resume(): void {
    const first = this.state === 'intro';
    this.panels.hide();
    this.setState('running');
    if (first) this.toasts.show('Monte vers le haut de la page : les poissons sont dans le texte.', 'info', 4000);
  }

  setState(state: GameState): void {
    this.state = state;
    this.layer.host.dataset.state = state;
    this.layer.uiHost.dataset.state = state;
    this.syncHud();
    document.dispatchEvent(new CustomEvent('penguin-exe:state', { detail: state }));
  }

  /**
   * Start point: just above the lowest element of the page (footer, last
   * block). The game is a climb from there up to the goal.
   */
  private spawn(): void {
    const start = this.startPlatform();
    const x = start ? start.x + Math.min(start.w * 0.1, 40) : window.scrollX + 40;
    const y = (start ? start.y : this.scan.floorY) - this.H * 1.5;
    this.body.x = x;
    this.body.y = y;
    this.body.vx = 0;
    this.body.vy = 0;
    this.prev.x = x;
    this.prev.y = y;
    this.ground = null;
    this.climbing = null;
    this.atPortal = null;
    this.portalHint.hidden = true;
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
      .filter((c) => c.key !== KEY_BOUNDS || c.y === scan.floorY) // keep the floor, drop the side walls
      .map((c) => ({ x: Math.max(0, c.x), y: c.y, w: Math.min(c.w, scan.pageWidth), h: 4 }));
    // Ladder = the list's marker column, at least 0.9 H wide.
    this.ladders = scan.ladders.map((l) => ({ ...l, w: Math.min(l.w, Math.max(l.padLeft, this.H * 0.9)) }));
    this.climbing = null;
    const ledges = buildLedges(tops, goalTop, {
      maxUp: PHYS.jumpHeight * this.H * REACH_SAFETY,
      maxSide: REACH_SIDE * this.H,
      ledgeWidth: Math.round(this.H * 2.2),
      ledgeHeight: Math.max(6, Math.round(this.H * 0.22)),
      targetX: goalLine ? goalLine.x + goalLine.w / 2 : scan.pageWidth / 2,
      pageWidth: scan.pageWidth,
      avoid: [...scan.colliders.filter((c) => c.key >= 0), ...scan.ignored],
    }, this.ladders);

    let id = scan.colliders.length;
    this.colliders = [
      ...scan.colliders,
      ...ledges.map((l): Collider => ({ ...l, id: id++, kind: 'platform', key: KEY_LEDGE })),
    ];
    this.portals = scan.portals.map((p) => ({ ...p, dest: this.portalDest(p, scan) }));
    this.atPortal = null;
    this.drawPortals();
    this.platformIds = new Set(this.colliders.filter((c) => c.kind === 'platform').map((c) => c.id));
    this.ground = null;
    this.drawLedges(ledges);
    this.drawLadders();
    this.freeze.setEligible(this.colliders, [...this.ladders.map((l) => l.key), ...this.portals.map((p) => p.key)]);
    this.freeze.render(this.colliders);
    this.fish.layout(scan.textNodes, this.goalElement(), this.H);
    this.pecks.setAllowed(scan.textNodes);
    this.pecks.layout();
    this.updateFlag();
    this.renderXray();

    this.layer.host.dataset.colliders = String(this.colliders.length);
    this.layer.host.dataset.ledges = String(ledges.length);
    // Ledges are a fallback: log their count so page authors can see when the
    // page has no natural way up.
    if (ledges.length !== this.ledgeCount) {
      this.ledgeCount = ledges.length;
      console.info(`[penguin-exe] ${ledges.length} ice ledge(s) added where the page had no way up.`);
    }
    this.layer.host.dataset.size = String(this.H);
    this.hud.invalidate();

    // The text reflowed (new width): the old position means nothing in the
    // new layout, so the penguin goes back to the start point. Score is kept.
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

  /**
   * Lowest platform that belongs to a page element, but high enough that the
   * penguin is not hidden behind the HUD dock when the page is scrolled to
   * the bottom.
   */
  private startPlatform(): Collider | undefined {
    const limit = Math.min(this.scan.floorY, this.scan.pageHeight - START_CLEARANCE);
    let best: Collider | undefined;
    let lowest: Collider | undefined;
    for (const c of this.colliders) {
      if (c.key < 0 || c.key === this.scan.goalKey) continue;
      if (!lowest || c.y > lowest.y) lowest = c;
      if (c.y <= limit && (!best || c.y > best.y)) best = c;
    }
    return best ?? lowest;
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

  /** X-ray entries: every page element with a game role, plus the game's ledges. */
  private renderXray(): void {
    if (!this.xray.active) return;
    const { elements, roles, portals, goalKey } = this.scan;
    const startKey = this.startPlatform()?.key;
    const byKey = new Map<number, Collider[]>();
    for (const c of this.colliders) {
      const list = byKey.get(c.key);
      if (list) list.push(c);
      else byKey.set(c.key, [c]);
    }
    const names: Record<string, XRole> = {
      text: 'plateforme',
      box: 'rebord',
      solid: 'bloc',
      ladder: 'échelle',
      portal: 'portail',
    };
    const entries: XEntry[] = [];
    elements.forEach((el, key) => {
      const role = roles[key];
      if (!role) return;
      const r = el.getBoundingClientRect();
      const xr: XRole = key === goalKey ? 'objectif' : key === startKey ? 'départ' : names[role]!;
      const portal = role === 'portal' ? portals.find((p) => p.key === key) : undefined;
      entries.push({
        rect: { x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height },
        tag: el.localName,
        role: xr,
        detail: portal ? `→ ${portal.hash}` : undefined,
        shapes: [
          ...(byKey.get(key) ?? []).map((c) => ({ rect: c as Rect, solid: c.kind === 'solid' })),
          ...this.ladders.filter((l) => l.key === key).map((l) => ({ rect: l as Rect, solid: true })),
        ],
      });
    });
    for (const c of byKey.get(KEY_LEDGE) ?? []) {
      entries.push({ rect: c, role: 'glace', detail: '(ajoutée)', shapes: [] });
    }
    this.xray.render(entries);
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
    if (input.wasPressed('restart') && this.state !== 'intro') {
      this.reset();
      return;
    }
    if (input.wasPressed('xray')) {
      const on = this.xray.toggle();
      this.renderXray();
      this.layer.host.dataset.xray = String(on);
      this.layer.announce(on ? 'Rayons X activés : la page montre ses éléments de jeu.' : 'Rayons X désactivés.');
    }
    switch (this.state) {
      case 'intro':
        if (input.wasPressed('confirm') || input.wasPressed('jump')) this.resume();
        return;
      case 'paused':
        if (input.wasPressed('pause') || input.wasPressed('confirm')) this.resume();
        else if (input.wasPressed('help')) this.showPause(this.panels.open !== 'help');
        return;
      case 'won':
        if (input.wasPressed('confirm')) this.reset();
        return;
      case 'running':
        if (input.wasPressed('pause') || input.wasPressed('help')) {
          this.showPause(input.wasPressed('help'));
          return;
        }
    }

    this.seconds += dt;
    const b = this.body;
    this.prev.x = b.x;
    this.prev.y = b.y;

    const dir = (input.isDown('right') ? 1 : 0) - (input.isDown('left') ? 1 : 0);
    if (!this.climbing) this.tryGrabLadder();
    if (this.climbing) this.stepClimb(dt, dir);
    else this.stepWalk(dt, dir);
    this.stepPortals(dt);
    this.peckTimer = Math.max(0, this.peckTimer - dt);
    if (input.wasPressed('peck') && !this.climbing) this.peck();

    // Fish.
    if (this.fish.collect(this.spriteRect()) > 0) {
      this.fx.burst(b.x + b.w / 2, b.y + this.H * 0.3, 'sparkle');
      if (this.fish.collected === this.fish.total && !this.flagReady) {
        this.flagReady = true;
        this.updateFlag();
        this.toasts.show('Tous les poissons sont trouvés. Grimpe jusqu’au titre pour planter le drapeau.', 'good', 4200);
      } else {
        const left = this.fish.total - this.fish.collected;
        this.toasts.show(`Poisson trouvé. Encore ${left}.`, 'good', 1800);
      }
    }

    // First-time tips, next to where they are needed.
    if (!this.climbing && this.ladderHere()) {
      this.toasts.once('ladder', 'Une liste sert d’échelle : ↑ pour grimper, Espace pour sauter.', 'info', 4000);
    }

    // Win: every fish found, standing on the goal.
    if (this.flagReady && this.ground && this.ground.key === this.scan.goalKey) this.win();

    // Safety net: never lost below the page.
    if (b.y > this.scan.pageHeight + 2000) this.spawn();

    this.syncHud();
  }

  /** Walking, jumping, falling. */
  private stepWalk(dt: number, dir: number): void {
    const input = this.input;
    const H = this.H;
    const b = this.body;

    // Horizontal movement.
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

    const fallSpeed = b.vy;
    const wasAir = !this.ground;
    const res = moveBody(b, dt, this.colliders, this.dropIgnore);
    this.ground = res.ground;
    if (wasAir && this.ground && fallSpeed > H * 12) this.fx.burst(b.x + b.w / 2, b.y + b.h, 'snow');

    if (this.ground && this.freeze.freeze(this.ground.key)) {
      this.freeze.render(this.colliders);
    }
  }

  // ---------------------------------------------------------------- ladders

  /** The ladder whose column the penguin's centre is in, if its body overlaps it. */
  private ladderHere(): LadderZone | undefined {
    const b = this.body;
    const cx = b.x + b.w / 2;
    return this.ladders.find(
      (l) => cx >= l.x && cx <= l.x + l.w && b.y < l.y + l.h && b.y + b.h > l.y - 6,
    );
  }

  /** ↑ grabs a ladder (also in mid-air); ↓ on top of a ladder climbs down it. */
  private tryGrabLadder(): void {
    const l = this.ladderHere();
    if (!l) return;
    const feet = this.body.y + this.body.h;
    const up = this.input.isDown('up') && feet > l.y + 2;
    const down = this.input.isDown('down') && feet < l.y + l.h - 2;
    if (!up && !down) return;
    this.climbing = l;
    this.ground = null;
    this.jumpBuffer = 0; // ↑ climbs here, it does not jump
    this.dropIgnore.clear();
    this.body.vx = 0;
    if (this.freeze.freeze(l.key)) this.freeze.render(this.colliders);
  }

  /** On a ladder: no gravity, ↑/↓ climb, ←/→ shuffle, Space jumps off. */
  private stepClimb(dt: number, dir: number): void {
    const l = this.climbing!;
    const b = this.body;
    const H = this.H;
    const input = this.input;

    if (input.wasPressed('jump')) {
      this.climbing = null;
      b.vy = -jumpVelocity(H) * 0.75;
      b.vx = dir * PHYS.maxSpeed * H * 0.6;
      return;
    }

    const vertical = (input.isDown('down') ? 1 : 0) - (input.isDown('up') ? 1 : 0);
    b.vy = vertical * PHYS.climbSpeed * H;
    b.vx = dir * PHYS.climbSideSpeed * H;
    if (dir !== 0) this.facing = dir > 0 ? 1 : -1;
    // Only solids block on a ladder: text lines are rungs, not floors.
    moveBody(b, dt, this.colliders, this.platformIds);

    const feet = b.y + b.h;
    const cx = b.x + b.w / 2;
    if (feet <= l.y) {
      // Top reached: stand on the ladder's top, the first item lands it.
      b.y = l.y - b.h;
      b.vy = 0;
      this.climbing = null;
    } else if ((vertical > 0 && feet >= l.y + l.h) || cx < l.x || cx > l.x + l.w) {
      this.climbing = null; // off the bottom or the side: fall
      b.vy = 0;
    }
  }

  private drawLadders(): void {
    this.ladderLayer.replaceChildren(
      ...this.ladders.map((l) => {
        const el = document.createElement('div');
        el.className = 'ladder';
        el.style.transform = `translate3d(${l.x}px, ${l.y}px, 0)`;
        el.style.width = `${l.w}px`;
        el.style.height = `${l.h}px`;
        for (const y of [...l.rungs, l.y + l.h]) {
          const rung = document.createElement('div');
          rung.className = 'rung';
          rung.style.top = `${y - l.y}px`;
          el.append(rung);
        }
        return el;
      }),
    );
  }

  // ---------------------------------------------------------------- peck

  /** Pecks the word in front of the beak, else the word under the feet. Visual only. */
  private peck(): void {
    this.peckTimer = 0.22;
    const s = this.spriteRect();
    const beakX = this.facing > 0 ? s.x + s.w + this.H * 0.12 : s.x - this.H * 0.12;
    const cx = s.x + s.w / 2;
    const feet = s.y + s.h;
    const word = this.pecks.peck([
      { x: beakX, y: s.y + this.H * 0.35 },
      { x: beakX, y: s.y + this.H * 0.7 },
      { x: cx + this.facing * s.w * 0.3, y: feet + 4 },
    ]);
    if (word) {
      this.toasts.once('peck', 'Le pingouin picore les mots : seul le jeu les voit abîmés.', 'info', 3600);
      this.layer.announce(`Picoré : « ${word} ».`);
    }
  }

  // ---------------------------------------------------------------- portals

  /** Where a portal leads: above the highest platform inside its target. */
  private portalDest(p: Portal, scan: ScanResult): { x: number; y: number } {
    let best: Collider | undefined;
    for (const c of scan.colliders) {
      if (c.key < 0 || c.kind !== 'platform') continue;
      const el = scan.elements[c.key]!;
      if (el !== p.target && !p.target.contains(el)) continue;
      if (!best || c.y < best.y || (c.y === best.y && c.x < best.x)) best = c;
    }
    if (best) return { x: best.x + Math.min(best.w * 0.1, 20), y: best.y - this.H - 2 };
    const r = p.target.getBoundingClientRect();
    return { x: r.left + window.scrollX + 10, y: r.top + window.scrollY - this.H - 2 };
  }

  /** Detects the portal under the penguin, shows the prompt, and warps on E. */
  private stepPortals(dt: number): void {
    this.portalCooldown = Math.max(0, this.portalCooldown - dt);
    const sprite = this.spriteRect();
    const reach = this.H * 0.6;
    // The penguin stands on the line that holds the link: look just under its feet too.
    const here =
      this.portals.find((p) =>
        p.rects.some((r) => overlaps(sprite, { x: r.x, y: r.y - reach, w: r.w, h: r.h + reach })),
      ) ?? null;

    if (here !== this.atPortal) {
      this.atPortal = here;
      if (here) {
        const r = here.rects[0]!;
        this.portalHint.innerHTML = `<kbd>E</kbd> Entrer dans le lien`;
        this.portalHint.style.transform = `translate3d(${r.x}px, ${r.y - this.H - 34}px, 0)`;
        this.toasts.once('portal', 'Ce lien est un portail : E pour y entrer.', 'portal', 3600);
        this.layer.announce(`Lien vers ${here.hash}. Appuie sur E pour y aller.`);
      }
      this.portalHint.hidden = !here;
    }

    if (here && this.input.wasPressed('act') && this.portalCooldown === 0) this.warp(here);
  }

  private warp(p: PortalGate): void {
    const b = this.body;
    this.fx.burst(b.x + b.w / 2, b.y + b.h / 2, 'warp');
    const inset = this.H * PHYS.aspect * PHYS.hitboxInset;
    b.x = p.dest.x + inset;
    b.y = p.dest.y;
    b.vx = 0;
    b.vy = 0;
    this.prev.x = b.x;
    this.prev.y = b.y;
    this.ground = null;
    this.climbing = null;
    this.portalCooldown = 0.5;
    this.atPortal = null;
    this.portalHint.hidden = true;
    if (this.freeze.freeze(p.key)) this.freeze.render(this.colliders);
    this.fx.burst(b.x + b.w / 2, b.y + b.h / 2, 'warp');
    this.camera(true);
    this.layer.announce(`Arrivé à ${p.hash}.`);
  }

  private drawPortals(): void {
    this.portalLayer.replaceChildren(
      ...this.portals.flatMap((p) =>
        p.rects.map((r) => {
          const el = document.createElement('div');
          el.className = 'portal';
          el.style.transform = `translate3d(${r.x}px, ${r.y}px, 0)`;
          el.style.width = `${r.w}px`;
          el.style.height = `${r.h}px`;
          return el;
        }),
      ),
    );
  }

  render(alpha: number): void {
    const x = this.prev.x + (this.body.x - this.prev.x) * alpha;
    const y = this.prev.y + (this.body.y - this.prev.y) * alpha;
    const inset = this.H * PHYS.aspect * PHYS.hitboxInset;
    let anim: Anim = 'idle';
    if (this.climbing) anim = this.body.vy !== 0 || this.body.vx !== 0 ? 'climb' : 'hang';
    else if (!this.ground) anim = this.body.vy < 0 ? 'jump' : 'fall';
    else if (this.peckTimer > 0) anim = 'peck';
    else if (Math.abs(this.body.vx) > this.H * 0.5) anim = 'walk';
    this.penguin.draw(x - inset, y, this.facing, anim);
    if (this.state === 'running') this.camera(false);

    this.hud.setCovering({ x: x - inset - window.scrollX, y: y - window.scrollY, w: this.H * PHYS.aspect, h: this.H });
    if (this.state !== 'running') {
      this.compass.hide();
      return;
    }
    const cx = x + this.body.w / 2;
    const cy = y + this.H / 2;
    if (this.flagReady) {
      const line = this.goalLines()[0];
      if (line) this.compass.point(line.x + line.w / 2, line.y, 'flag');
    } else {
      const f = this.fish.nearest(cx, cy);
      if (f) this.compass.point(f.x, f.y, 'fish');
      else this.compass.hide();
    }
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
    this.toasts.clear();
    this.panels.show(
      'win',
      'Page conquise',
      `<p class="lead">Le drapeau flotte sur le titre.</p>
       <dl class="stats">
         <div><dt>Temps</dt><dd>${time}</dd></div>
         <div><dt>Poissons</dt><dd>${this.fish.collected}/${this.fish.total}</dd></div>
         <div><dt>Page gelée</dt><dd>${pct} %</dd></div>
       </dl>`,
      [
        { label: 'Rejouer', key: 'Entrée', primary: true, run: () => this.reset() },
        { label: 'Quitter', key: 'P', run: () => this.options.onQuit() },
      ],
    );
    this.layer.announce(`Page conquise en ${time}, ${pct} % de la page gelée. Entrée pour rejouer, P pour quitter.`);
  }

  private objective(): string {
    if (this.state === 'won') return 'Page conquise';
    if (this.flagReady) return 'Grimpe jusqu’au titre';
    return 'Trouve les poissons';
  }

  private syncHud(): void {
    this.hud.update({
      fish: this.fish.collected,
      fishTotal: this.fish.total,
      takeover: this.freeze.percent,
      seconds: this.seconds,
      objective: this.objective(),
    });
    const host = this.layer.host.dataset;
    host.fish = `${this.fish.collected}/${this.fish.total}`;
    host.takeover = String(this.freeze.percent);
  }
}

/** Space kept free under the start point for the HUD dock (px). */
const START_CLEARANCE = 96;

function clampAbs(v: number, max: number): number {
  return Math.max(-max, Math.min(max, v));
}
