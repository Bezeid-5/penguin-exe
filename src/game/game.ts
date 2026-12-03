import { spawnPoint, type Spawn } from '../world/spawn';
import { Bubble, Guide, guideText, tipText, type GuideEvent, type TipId } from '../ui/guide';
import { Sound } from '../audio/sound';
import { TouchPad } from '../ui/touchpad';
import { actKind, type ActKind } from '../mechanics/act';
import { FISH_COUNT, flapVelocity, jumpVelocity, PHYS, reachUp, REACH_SIDE, WALL_MIN_HEIGHT } from '../config';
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
import { goalHtml, helpHtml, Panels, type PanelAction } from '../ui/panels';
import { ENDING, SAYINGS, STORY, STORY_TITLES } from '../ui/story';
import { Toasts } from '../ui/toasts';
import type { Layer } from '../ui/layer';
import { FISH_SVG, FLAG_SVG, PENGUIN_SVG } from '../ui/sprites';
import { buildLedges } from '../world/reach';
import { scanPage, type Ladder, type Portal, type ScanResult } from '../world/scanner';

/** A ladder's climbable column (document px). */
type LadderZone = Ladder;

/**
 * Side of a block (card, image, button...) the penguin can cling to and jump
 * off. `out`: the side the penguin is on (-1: left of the edge, 1: right).
 */
interface Wall {
  x: number;
  top: number;
  bottom: number;
  out: 1 | -1;
  key: number;
}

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
  private walls: Wall[] = [];
  /** Wall touched this step, and grace time to jump off it after letting go. */
  private lastWall: Wall | null = null;
  private wallCoyote = 0;
  private clinging = false;
  /** Wing flaps left in this jump (1 per jump, refilled on landing or a wall jump). */
  private flaps = 1;
  private flapTimer = 0;
  /** Height (px) of the page's fixed/sticky bars at the top of the viewport. */
  private topInset = 0;
  private insetFrames = 0;
  /** World layer drawn above the page's fixed header (penguin or flag under it). */
  private raised = false;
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
  private readonly pad: TouchPad;
  readonly sound = new Sound();
  private readonly guide = new Guide();
  /** Intro card on screen. */
  private introCard = 0;
  /** What the penguin already said in this game. */
  private readonly said = new Set<string>();
  private readonly bubble: Bubble;
  /** Distance walked on the ground (guide step "move"). */
  private walked = 0;
  /** Highest point reached (lowest y) and time since it improved (tip "stuck"). */
  private bestY = Infinity;
  private stuckTime = 0;
  /** Portal the hint text was written for (rewritten when the pad shows or hides). */
  private portalHintFor: PortalGate | null = null;
  private readonly pecks: Pecks;
  /** Time left in the peck animation (s). */
  private peckTimer = 0;
  /** Time left in the happy hop after a fish (s). */
  private joyTimer = 0;
  /** A word is in reach of the beak (refreshed every few frames). */
  private wordNear = false;
  private actFrames = 0;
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
    this.hud = new Hud(layer.hud, {
      onPause: () => {
        if (this.state === 'running') this.showPause();
        else if (this.state === 'paused') this.resume();
      },
      onSound: () => this.toggleSound(),
    });
    this.panels = new Panels(layer.overlay, () => this.sound.play('ui'));
    this.toasts = new Toasts(layer.toasts, (m) => layer.announce(m));
    this.compass = new Compass(layer.compass);
    this.pad = new TouchPad(layer.pad, input);
    this.bubble = new Bubble(layer.bubble, () => {
      this.guide.skip();
      this.showGuideStep();
      this.layer.announce('Guide passé.');
    });
    this.pad.onVisibility = (on) => {
      this.portalHintFor = null;
      if (this.bubble.kind === 'guide') this.showGuideStep();
      // With the pad on screen, the HUD and messages move to the top.
      this.layer.uiHost.dataset.pad = on ? 'on' : 'off';
      this.hud.invalidate();
    };
    this.pad.attach();
    // Audio may only start after a gesture: the start click/key usually is
    // one; if the game was started by script, the first touch or key is.
    this.sound.unlock();
    window.addEventListener('pointerdown', this.unlockSound, true);
    window.addEventListener('keydown', this.unlockSound, true);
    document.addEventListener('visibilitychange', this.onVisibility);

    this.rescan();
    this.reset(true);
    this.watcher = new LayoutWatcher(options.root, (n) => layer.owns(n), () => this.rescan());
  }

  destroy(): void {
    this.watcher.disconnect();
    this.pad.detach();
    window.removeEventListener('pointerdown', this.unlockSound, true);
    window.removeEventListener('keydown', this.unlockSound, true);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.sound.close();
  }

  private readonly unlockSound = (): void => this.sound.unlock();

  private readonly onVisibility = (): void => {
    if (document.hidden || this.state === 'paused') this.sound.suspend();
    else this.sound.resume();
  };

  /** Sound on/off, with a short message; `refresh` re-draws the pause menu. */
  toggleSound(refresh = false): void {
    const muted = this.sound.toggle();
    if (!muted) this.sound.play('ui');
    this.toasts.show(muted ? 'Son coupé.' : 'Son activé.', 'info', 1400);
    this.syncHud();
    if (refresh && this.state === 'paused') this.showPause();
  }

  // ---------------------------------------------------------------- state

  /** New game. `intro`: show the start screen first (first launch only). */
  reset(intro = false): void {
    this.freeze.reset();
    this.pecks.clear();
    this.fish.setObstacles(this.scan.colliders.filter((c) => c.key >= 0));
    this.fish.place(this.scan.textNodes, FISH_COUNT, this.goalElement(), this.H);
    this.freeze.render(this.colliders);
    this.seconds = 0;
    this.flagReady = false;
    this.bestY = Infinity;
    this.stuckTime = 0;
    this.said.clear();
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

  /** Story intro: three cards, "Passer" always there. */
  private showIntro(card = 0): void {
    this.setState('intro');
    this.introCard = card;
    const last = card === STORY.length - 1;
    const art = [PENGUIN_SVG, FISH_SVG, FLAG_SVG][card] ?? PENGUIN_SVG;
    const dots = STORY.map((_, i) => `<i class="${i === card ? 'on' : ''}"></i>`).join('');
    const body = `
      <div class="story-art" data-card="${card}">${art}</div>
      <p class="story-text">${STORY[card]}</p>
      <div class="story-dots" aria-hidden="true">${dots}</div>`;
    const actions: PanelAction[] = last
      ? [
          { label: 'Jouer', key: 'Entrée', primary: true, run: () => this.resume() },
          { label: 'Quitter', key: 'P', run: () => this.options.onQuit() },
        ]
      : [
          { label: 'Suivant', key: 'Entrée', primary: true, run: () => this.showIntro(card + 1) },
          { label: 'Passer', key: 'Échap', run: () => this.resume() },
        ];
    this.panels.show('intro', STORY_TITLES[card] ?? '', body, actions);
    this.layer.announce(`${STORY[card]} ${last ? 'Entrée pour jouer.' : 'Entrée pour la suite, Échap pour passer.'}`);
  }

  /** Pause menu, with the help card for this device. */
  private showPause(): void {
    this.setState('paused');
    const xray = this.layer.host.dataset.xray === 'true';
    this.panels.show(
      'pause',
      'Pause',
      `<p class="lead">Le pingouin attend sur la page.</p>
       ${goalHtml(this.fish.total)}
       ${helpHtml(this.pad.visible, this.guide.seenTips())}`,
      [
        { label: 'Reprendre', key: 'Échap', primary: true, run: () => this.resume() },
        {
          label: 'Revoir le guide',
          key: '',
          run: () => {
            this.guide.start(true);
            this.resume();
            this.showGuideStep();
          },
        },
        { label: xray ? 'Rayons X : oui' : 'Rayons X', key: 'X', run: () => this.toggleXray(true) },
        { label: this.sound.muted ? 'Son : coupé' : 'Son : activé', key: 'M', run: () => this.toggleSound(true) },
        { label: 'Recommencer', key: 'R', run: () => this.reset() },
        { label: 'Quitter', key: 'P', run: () => this.options.onQuit() },
      ],
    );
    this.layer.announce('Jeu en pause. Échap pour reprendre.');
  }

  /** X-ray view on/off; `refresh` re-draws the pause menu (its label changes). */
  private toggleXray(refresh = false): void {
    const on = this.xray.toggle();
    this.renderXray();
    this.layer.host.dataset.xray = String(on);
    this.layer.announce(on ? 'Rayons X activés : la page montre ses éléments de jeu.' : 'Rayons X désactivés.');
    if (refresh && this.state === 'paused') this.showPause();
  }

  /** The penguin says something, once per game per id, if the bubble is free. */
  private say(id: string, text: string): void {
    if (this.said.has(id)) return;
    this.said.add(id);
    if (this.bubble.kind === 'guide') return;
    this.bubble.show(text, 'say', 2500);
  }

  private resume(): void {
    const first = this.state === 'intro';
    this.panels.hide();
    this.setState('running');
    if (first) {
      this.guide.start();
      if (this.guide.active) this.showGuideStep();
      else this.toasts.show('Monte vers le haut de la page : les poissons sont dans le texte.', 'info', 4000);
    }
  }

  // ---------------------------------------------------------------- guide

  /** Shows the current guide step (or clears the guide bubble when it is over). */
  private showGuideStep(): void {
    const step = this.guide.step;
    if (!step) {
      if (this.bubble.kind === 'guide') this.bubble.hide();
      this.pad.pulse(null);
      return;
    }
    const text = guideText(step, this.pad.visible);
    this.bubble.show(text, 'guide');
    this.layer.announce(text);
    this.pad.pulse(step === 'move' ? 'stick' : step === 'jump' ? 'jump' : null);
  }

  private guideEvent(e: GuideEvent): void {
    if (!this.guide.on(e)) return;
    this.sound.play('step');
    this.showGuideStep();
  }

  /** A tip, once per game: in the bubble if it is free, else as a message. */
  private tip(id: TipId): void {
    if (!this.guide.tip(id)) return;
    const text = tipText(id, this.pad.visible);
    if (this.bubble.kind === 'guide') this.toasts.show(text, 'info', 4000);
    else this.bubble.show(text, 'tip', 4000);
    this.layer.announce(text);
  }

  setState(state: GameState): void {
    this.state = state;
    this.layer.host.dataset.state = state;
    this.layer.uiHost.dataset.state = state;
    if (state === 'paused') this.sound.suspend();
    else if (!document.hidden) this.sound.resume();
    this.syncHud();
    document.dispatchEvent(new CustomEvent('penguin-exe:state', { detail: state }));
  }

  /**
   * Start point: just above the lowest element of the page (footer, last
   * block). The game is a climb from there up to the goal.
   */
  private spawn(): void {
    // A free spot on the start platform (never inside a block).
    const { x, y } = this.spawnSpot();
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
    this.lastWall = null;
    this.wallCoyote = 0;
    this.clinging = false;
    this.flaps = 1;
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
    // Measure the page without the game's layer, then clip the layer to it.
    this.layer.fitPage(null);
    const scan = scanPage(this.options.root);
    this.layer.fitPage({ width: scan.pageWidth, height: scan.pageHeight });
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
    this.walls = this.buildWalls(scan);
    const wallColumns: Rect[] = this.walls.map((w) => ({ x: w.x - 2, y: w.top, w: 4, h: w.bottom - w.top }));
    const ledges = buildLedges(tops, goalTop, {
      maxUp: reachUp(this.H),
      maxSide: REACH_SIDE * this.H,
      ledgeWidth: Math.round(this.H * 2.2),
      ledgeHeight: Math.max(6, Math.round(this.H * 0.22)),
      targetX: goalLine ? goalLine.x + goalLine.w / 2 : scan.pageWidth / 2,
      pageWidth: scan.pageWidth,
      avoid: [...scan.colliders.filter((c) => c.key >= 0), ...scan.ignored],
    }, [...this.ladders, ...wallColumns]);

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
    this.fish.setObstacles(scan.colliders.filter((c) => c.key >= 0));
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
    return this.spawnSpot().platform as Collider | undefined;
  }

  /** Start point: lowest element above the HUD's clearance, where the body fits. */
  private spawnSpot(): Spawn {
    const limit = Math.min(this.scan.floorY, this.scan.pageHeight - START_CLEARANCE);
    const own = this.colliders.filter((c) => c.key >= 0 && c.key !== this.scan.goalKey);
    const solids = this.colliders.filter((c) => c.kind === 'solid' && c.key >= 0);
    const box = { w: this.body.w || this.H * PHYS.aspect, h: this.body.h || this.H };
    const spot = spawnPoint(own, solids, box, limit);
    if (spot.platform) return spot;
    // No element at all: the page's floor.
    return { x: window.scrollX + 40, y: this.scan.floorY - box.h - 1, platform: undefined };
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
    if (input.wasPressed('sound')) this.toggleSound(true);
    if (input.wasPressed('xray')) this.toggleXray(true);
    switch (this.state) {
      case 'intro':
        if (input.wasPressed('pause')) this.resume();
        else if (input.wasPressed('confirm') || input.wasPressed('jump')) {
          if (this.introCard < STORY.length - 1) this.showIntro(this.introCard + 1);
          else this.resume();
        }
        return;
      case 'paused':
        if (input.wasPressed('pause') || input.wasPressed('confirm') || input.wasPressed('help')) this.resume();
        return;
      case 'won':
        if (input.wasPressed('confirm')) this.reset();
        return;
      case 'running':
        if (input.wasPressed('pause') || input.wasPressed('help')) {
          this.showPause();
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
    this.flapTimer = Math.max(0, this.flapTimer - dt);
    this.joyTimer = Math.max(0, this.joyTimer - dt);
    if (--this.actFrames <= 0) {
      this.actFrames = 6;
      this.wordNear = !this.climbing && this.pecks.canPeck(this.peckPoints());
    }
    if (input.wasPressed('act')) {
      const kind = this.currentAct();
      if (kind === 'portal' && this.atPortal && this.portalCooldown === 0) this.warp(this.atPortal);
      else if (kind === 'peck' || (kind === null && !this.climbing)) this.peck();
    }

    // Fish.
    if (this.fish.collect(this.spriteRect()) > 0) {
      this.fx.burst(b.x + b.w / 2, b.y + this.H * 0.3, 'sparkle');
      this.sound.play('fish');
      this.hud.gulp();
      this.joyTimer = 0.4;
      this.guideEvent('fish');
      if (this.fish.collected === 1 && this.fish.total > 1) this.say('firstFish', SAYINGS.firstFish(this.fish.total - 1));
      if (this.fish.collected === this.fish.total && !this.flagReady) {
        this.flagReady = true;
        this.updateFlag();
        this.guideEvent('allFish');
        this.say('lastFish', SAYINGS.lastFish);
        this.toasts.show('Tous les poissons sont trouvés. Grimpe jusqu’au titre pour planter le drapeau.', 'good', 4200);
      } else {
        const left = this.fish.total - this.fish.collected;
        this.toasts.show(`Poisson trouvé. Encore ${left}.`, 'good', 1800);
      }
    }

    // Guide: "move" is done after a few steps on the ground.
    if (this.ground) {
      this.walked += Math.abs(b.x - this.prev.x);
      if (this.walked > this.H * 1.5) this.guideEvent('moved');
    }
    // Tip: no new height reached for 10 s.
    if (b.y < this.bestY - this.H) {
      this.bestY = b.y;
      this.stuckTime = 0;
    } else if ((this.stuckTime += dt) > 10) {
      this.tip('stuck');
    }

    // First-time tips, next to where they are needed.
    if (!this.climbing && this.ladderHere()) {
      this.tip('ladder');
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

    // Walls: holding toward the side of a block while in the air clings to it.
    const touch = this.ground ? null : this.wallTouch(dir);
    if (touch) this.tip('wall');
    this.clinging = touch !== null && b.vy >= 0;
    if (touch) {
      this.lastWall = touch;
      this.wallCoyote = PHYS.coyoteTime;
    } else {
      this.wallCoyote = Math.max(0, this.wallCoyote - dt);
    }

    // Jump: buffer + coyote time. In the air: wall jump, else one wing flap.
    const jumpHeld = input.isDown('jump') || input.isDown('up');
    const pressed = input.wasPressed('jump') || input.wasPressed('up');
    if (pressed) this.jumpBuffer = PHYS.jumpBuffer;
    else this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    this.coyote = this.ground ? PHYS.coyoteTime : Math.max(0, this.coyote - dt);
    if (this.ground) this.flaps = 1;
    if (this.jumpBuffer > 0 && this.coyote > 0) {
      b.vy = -jumpVelocity(H);
      this.sound.play('jump');
      this.guideEvent('jumped');
      this.jumpBuffer = 0;
      this.coyote = 0;
      this.ground = null;
    } else if (pressed && !this.ground) {
      if (this.wallCoyote > 0 && this.lastWall) this.wallJump(this.lastWall);
      else if (this.flaps > 0) this.flap();
      this.jumpBuffer = 0;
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
    b.vy = Math.min(b.vy + g * dt, (this.clinging ? PHYS.wallSlide : PHYS.maxFall) * H);

    const fallSpeed = b.vy;
    const wasAir = !this.ground;
    const prevX = b.x;
    const res = moveBody(b, dt, this.colliders, this.dropIgnore);
    this.ground = res.ground;
    if (!this.ground) this.catchWall(prevX, dir);
    if (wasAir && this.ground && fallSpeed > H * 12) {
      this.fx.burst(b.x + b.w / 2, b.y + b.h, 'snow');
      this.sound.play('land');
    }

    if (this.ground && this.freeze.freeze(this.ground.key)) {
      this.freeze.render(this.colliders);
      this.sound.play('freeze');
    }
  }

  // ---------------------------------------------------------------- walls, flap

  /**
   * Sides of blocks (cards, boxes with a background, images, controls) at
   * least 1.5 H tall, with room for the penguin outside them.
   */
  private buildWalls(scan: ScanResult): Wall[] {
    const H = this.H;
    const room = H * PHYS.aspect;
    const walls: Wall[] = [];
    for (const k of scan.blocks) {
      if (k.h < H * WALL_MIN_HEIGHT || k.w < H) continue;
      const top = k.y;
      const bottom = Math.min(k.y + k.h, scan.floorY);
      if (k.x - room >= 0) walls.push({ x: k.x, top, bottom, out: -1, key: k.key });
      if (k.x + k.w + room <= scan.pageWidth) walls.push({ x: k.x + k.w, top, bottom, out: 1, key: k.key });
    }
    return walls;
  }

  /** The wall the penguin is pressed against: in the air, holding toward it, from outside. */
  private wallTouch(dir: number): Wall | null {
    if (dir === 0) return null;
    const b = this.body;
    const tol = 3;
    const cy = b.y + b.h / 2;
    for (const w of this.walls) {
      if (dir !== -w.out || cy < w.top - this.H * 0.3 || cy > w.bottom) continue;
      const edge = w.out < 0 ? b.x + b.w : b.x;
      const centreOutside = w.out < 0 ? b.x + b.w / 2 < w.x : b.x + b.w / 2 > w.x;
      if (centreOutside && Math.abs(edge - w.x) <= tol) return w;
    }
    return null;
  }

  /**
   * Blocks with only a top edge (cards, images) do not stop the penguin
   * sideways. Holding toward one in the air stops it at the side, so it can
   * cling there instead of passing through.
   */
  private catchWall(prevX: number, dir: number): void {
    if (dir === 0) return;
    const b = this.body;
    const cy = b.y + b.h / 2;
    for (const w of this.walls) {
      if (dir !== -w.out || cy < w.top - this.H * 0.3 || cy > w.bottom) continue;
      if (w.out < 0 && prevX + b.w <= w.x + 0.5 && b.x + b.w > w.x) {
        b.x = w.x - b.w;
        b.vx = 0;
        return;
      }
      if (w.out > 0 && prevX >= w.x - 0.5 && b.x < w.x) {
        b.x = w.x;
        b.vx = 0;
        return;
      }
    }
  }

  private wallJump(w: Wall): void {
    const b = this.body;
    b.vy = -jumpVelocity(this.H) * PHYS.wallJumpFactor;
    b.vx = w.out * PHYS.wallKick * this.H;
    this.facing = w.out;
    this.flaps = 1;
    this.wallCoyote = 0;
    this.lastWall = null;
    this.clinging = false;
    this.fx.burst(w.x, b.y + b.h * 0.6, 'snow');
    this.sound.play('wall');
  }

  private flap(): void {
    const b = this.body;
    b.vy = Math.min(b.vy, -flapVelocity(this.H));
    this.flaps--;
    this.flapTimer = 0.3;
    this.fx.burst(b.x + b.w / 2, b.y + b.h, 'snow');
    this.sound.play('flap');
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
    this.flaps = 1;
    this.clinging = false;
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

  /** What the Action button does right now (portal, peck, or nothing). */
  currentAct(): ActKind {
    return actKind(this.atPortal !== null, this.climbing !== null, this.wordNear);
  }

  /** Where the beak looks for a word: in front of it, then under the feet. */
  private peckPoints(): { x: number; y: number }[] {
    const s = this.spriteRect();
    const beakX = this.facing > 0 ? s.x + s.w + this.H * 0.12 : s.x - this.H * 0.12;
    const cx = s.x + s.w / 2;
    const feet = s.y + s.h;
    return [
      { x: beakX, y: s.y + this.H * 0.35 },
      { x: beakX, y: s.y + this.H * 0.7 },
      { x: cx + this.facing * s.w * 0.3, y: feet + 4 },
    ];
  }

  /** Pecks the word in front of the beak, else the word under the feet. Visual only. */
  private peck(): void {
    this.peckTimer = 0.22;
    this.sound.play('peck');
    // With no word in reach, Pecks shows a puff of snow (the key did something).
    const word = this.pecks.peck(this.peckPoints());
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
        const key = this.pad.visible ? 'Portail' : 'E';
        this.tip('link');
        this.layer.announce(`Lien vers ${here.hash}. Appuie sur ${key} pour y aller.`);
      }
      this.portalHint.hidden = !here;
    }
    if (here && here !== this.portalHintFor) {
      const r = here.rects[0]!;
      const key = this.pad.visible ? '<kbd>Portail</kbd>' : '<kbd>E</kbd>';
      this.portalHint.innerHTML = `${key} Entrer dans le lien`;
      this.portalHint.style.transform = `translate3d(${r.x}px, ${r.y - this.H - 34}px, 0)`;
    }
    this.portalHintFor = here;
    this.pad.setAct(this.currentAct());
  }

  private warp(p: PortalGate): void {
    const b = this.body;
    this.sound.play('portal');
    this.say('firstPortal', SAYINGS.firstPortal);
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
    else if (this.clinging) anim = 'cling';
    else if (this.flapTimer > 0) anim = 'flap';
    else if (!this.ground) anim = this.body.vy < 0 ? 'jump' : 'fall';
    else if (this.peckTimer > 0) anim = 'peck';
    else if (this.joyTimer > 0) anim = 'joy';
    else if (Math.abs(this.body.vx) > this.H * 0.5) anim = 'walk';
    this.penguin.draw(x - inset, y, this.facing, anim);
    this.bubble.place(x + this.body.w / 2 - window.scrollX, y - window.scrollY);
    if (this.insetFrames-- <= 0) {
      this.insetFrames = 15;
      this.topInset = measureTopInset();
      this.compass.setTopInset(this.topInset);
      this.layer.uiHost.style.setProperty('--pxe-top', `${this.topInset}px`);
      this.hud.invalidate();
    }
    if (this.state === 'running') this.camera(false);
    this.raiseOverHeader(y);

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

  /**
   * When the penguin (or the planted flag) is under the page's fixed header
   * and the page cannot scroll further up, the world layer is drawn above the
   * header for that time, so they stay visible. Otherwise it stays below, so
   * the game never covers the host app's navigation.
   */
  private raiseOverHeader(penguinY: number): void {
    let top = penguinY;
    if (this.state === 'won') {
      const line = this.goalLines()[0];
      if (line) top = Math.min(top, line.y - this.H * 1.3);
    }
    const under = this.topInset > 0 && top - window.scrollY < this.topInset;
    if (under !== this.raised) {
      this.raised = under;
      this.layer.host.style.zIndex = under ? '2147482999' : '0';
    }
  }

  /** Scrolls the page so the penguin stays inside a band of the viewport. */
  private camera(snap: boolean): void {
    // The band starts under the page's fixed/sticky header and ends above
    // the touch pad, so the penguin is never under the player's thumbs.
    const inset = this.topInset;
    const vh = Math.max(this.H * 4, window.innerHeight - inset - this.pad.bottomInset());
    const vw = window.innerWidth;
    const cx = this.body.x + this.body.w / 2;
    const cy = this.body.y + this.H / 2;
    const maxTop = Math.max(0, this.scan.pageHeight - window.innerHeight);
    const maxLeft = Math.max(0, this.scan.pageWidth - vw);

    let top = window.scrollY;
    const rel = cy - inset; // penguin centre, measured from the header's bottom
    if (snap) top = rel - vh * 0.45;
    else if (rel - top < vh * 0.3) top = rel - vh * 0.3;
    else if (rel - top > vh * 0.65) top = rel - vh * 0.65;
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
    this.guideEvent('won');
    this.sound.play('win');
    this.updateFlag();
    this.bubble.hide();
    this.pad.pulse(null);
    this.celebrate();
    // Show the planted flag: the camera stops following once the game is won.
    this.topInset = measureTopInset();
    this.camera(true);
    const line = this.goalLines()[0];
    if (line) {
      const flagTop = line.y - this.H * 1.3 - 8;
      if (flagTop - window.scrollY < this.topInset) {
        window.scrollTo({ top: Math.max(0, flagTop - this.topInset), behavior: 'instant' });
      }
    }
    const time = formatTime(this.seconds);
    const pct = this.freeze.percent;
    this.toasts.clear();
    this.panels.show(
      'win',
      'Page conquise !',
      `<div class="story-art win-art">${FLAG_SVG}</div>
       <dl class="stats">
         <div><dt>Temps</dt><dd>${time}</dd></div>
         <div><dt>Poissons</dt><dd>${this.fish.collected}/${this.fish.total}</dd></div>
         <div><dt>Page conquise</dt><dd>${pct} %</dd></div>
       </dl>
       <p class="story-text ending">${ENDING}</p>`,
      [
        { label: 'Rejouer', key: 'Entrée', primary: true, run: () => this.reset() },
        { label: 'Quitter', key: 'P', run: () => this.options.onQuit() },
      ],
    );
    this.layer.announce(`Page conquise en ${time}, ${pct} % de la page gelée. Entrée pour rejouer, P pour quitter.`);
  }

  /** Win: confetti from the flag, frost running down the page. */
  private celebrate(): void {
    const line = this.goalLines()[0];
    if (line) this.fx.burst(line.x + line.w, line.y - this.H, 'confetti');
    if (this.reducedMotion) return;
    const sweep = document.createElement('div');
    sweep.className = 'frost-sweep';
    sweep.style.height = `${this.scan.pageHeight}px`;
    sweep.style.width = `${this.scan.pageWidth}px`;
    this.fxLayer.append(sweep);
    window.setTimeout(() => sweep.remove(), 1500);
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
      muted: this.sound.muted,
    });
    const host = this.layer.host.dataset;
    host.fish = `${this.fish.collected}/${this.fish.total}`;
    host.takeover = String(this.freeze.percent);
  }
}

/**
 * Bottom (viewport px) of the page's fixed or sticky bars at the top of the
 * screen: headers, menus. Found by hit-testing a few points of the top edge,
 * so it also sees bars outside `root`. The game's own layers are
 * click-through and not hit.
 */
function measureTopInset(): number {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let inset = 0;
  const seen = new Set<Element>();
  for (const fx of [0.1, 0.5, 0.9]) {
    for (let el = document.elementFromPoint(vw * fx, 2); el && el !== document.body; el = el.parentElement) {
      if (seen.has(el)) break;
      seen.add(el);
      const pos = getComputedStyle(el).position;
      if (pos !== 'fixed' && pos !== 'sticky') continue;
      const r = el.getBoundingClientRect();
      if (r.top <= 2 && r.bottom > 0 && r.bottom < vh * 0.4) inset = Math.max(inset, r.bottom);
      break;
    }
  }
  return Math.round(inset);
}

/** Space kept free under the start point for the HUD dock (px). */
const START_CLEARANCE = 96;

function clampAbs(v: number, max: number): number {
  return Math.max(-max, Math.min(max, v));
}
