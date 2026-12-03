# Jeu tactile, guide, histoire et son : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** rendre penguin-exe jouable au doigt et au clavier sur tout appareil, avec 3 commandes, un guide qui fait jouer, une histoire courte, du son synthétisé et une identité visuelle unifiée.

**Architecture:** le tactile alimente le même objet `Input` que le clavier (nouvelles méthodes `press`/`release`), donc la physique ne change pas. Les nouveautés sont des modules isolés avec un cœur pur testable (`stickToActions`, `Guide`, préférences son) et une fine couche DOM dans le calque d'interface (shadow DOM). `Game` ne fait que brancher les événements.

**Tech Stack:** Vite, TypeScript strict, DOM natif, Web Audio, Vitest. Aucune dépendance d'exécution.

**Spec:** `docs/superpowers/specs/2026-12-03-jeu-tactile-guide-design.md`

## Global Constraints

- Aucune dépendance d'exécution ; aucun fichier audio ou image ajouté (sons synthétisés, sprites en SVG inline).
- Tous les textes visibles en français.
- Aucune mutation du DOM hôte : tout est dessiné dans `#penguin-exe-root` / `#penguin-exe-ui` (amendement 1).
- Pas de capture de touches dans les champs éditables (amendement 5) ; la manette ne bloque que ses propres gestes (`touch-action: none` sur la manette seulement).
- Cibles tactiles ≥ 48 px ; bouton Saut ≥ 72 px ; marges `env(safe-area-inset-*)`.
- `prefers-reduced-motion` : pas d'animation décorative (confettis, pulsation, givre animé).
- Clés `localStorage` : `pxe-guide-done`, `pxe-sound`. Son activé par défaut.
- Tailles de test : 320×568, 390×844, 844×390, 768×1024, 1024×768, 1280×800, 1920×1080.
- **Règles Git de l'utilisateur :** l'agent ne lance jamais `git add`, `git commit`, `git push`. Aucune étape « Commit » ici : à la fin, routine de fin de phase (check, builds, scénarios MCP avec captures, rapport en français, commandes Git à donner, attente).

## Review Focus

1. **Doigt levé hors de la manette, ou geste annulé** (`pointercancel`, appel entrant, perte de focus) : toutes les actions tactiles se relâchent, le pingouin ne continue pas à marcher. → test dans la tâche 3.
2. **Tablette avec clavier** : un appui clavier cache la manette, un toucher la réaffiche ; les deux entrées ne se bloquent pas. → test dans la tâche 3.
3. **`localStorage` indisponible** (navigation privée, iframe sandbox, exception à l'accès) : guide et son marchent en mémoire, sans erreur. → tests dans les tâches 4 et 6.
4. **Pas de Web Audio, ou contexte bloqué** (pas de geste) : silence, aucune exception. → test dans la tâche 4.
5. **Rotation portrait ↔ paysage en pleine partie** : la manette se replace, la marge basse de la caméra suit, le pingouin reste visible au-dessus de la manette. → vérification MCP dans la tâche 8.

---

### Task 1: Entrées : 3 commandes, son, entrées virtuelles

**Files:**
- Modify: `src/core/input.ts`
- Test: `tests/input.test.ts`

**Interfaces:**
- Produces: `type Action` sans `'peck'`, avec `'sound'` ; `KEYMAP` : `KeyF` retiré, `KeyM: 'sound'` ajouté ; `Input.press(action: Action): void`, `Input.release(action: Action): void`, `Input.releaseAll(): void` ; `Input.onKey?: () => void` (appelé à chaque keydown de jeu, sert à cacher la manette).

- [ ] **Step 1: Tests**

```ts
it('maps M to sound and no longer maps F', () => {
  expect(KEYMAP.KeyM).toBe('sound');
  expect(KEYMAP.KeyF).toBeUndefined();
});
it('virtual press/release behaves like a key', () => {
  const i = new Input();
  i.press('jump');
  expect(i.isDown('jump')).toBe(true);
  expect(i.wasPressed('jump')).toBe(true);
  i.endStep();
  i.press('jump'); // still held: not a new press
  expect(i.wasPressed('jump')).toBe(false);
  i.release('jump');
  expect(i.isDown('jump')).toBe(false);
});
it('releaseAll clears held and pressed actions', () => {
  const i = new Input();
  i.press('left'); i.press('jump');
  i.releaseAll();
  expect(i.isDown('left')).toBe(false);
  expect(i.wasPressed('jump')).toBe(false);
});
```

- [ ] **Step 2:** `npm test -- input` → FAIL (`press` inexistant, `KeyM` non défini).
- [ ] **Step 3:** implémenter dans `src/core/input.ts`. `press` ajoute à `pressed` seulement si l'action n'était pas déjà dans `down`. `onKeyDown` appelle `this.onKey?.()` après `preventDefault`.
- [ ] **Step 4:** `npm run check` → tsc signale les usages de `'peck'` dans `game.ts` : les laisser pour la tâche 2, mais `npm test -- input` doit passer.

### Task 2: Agir = portail ou picorage

**Files:**
- Create: `src/mechanics/act.ts`
- Modify: `src/game/game.ts` (`stepPortals` ligne ~807, appel `peck()` ligne ~482)
- Test: `tests/act.test.ts`

**Interfaces:**
- Consumes: Task 1 (`'act'`, plus de `'peck'`).
- Modify aussi : `src/mechanics/peck.ts` (`canPeck(points: readonly { x: number; y: number }[]): boolean`, public, réutilise `wordAt`).
- Produces: `export type ActKind = 'portal' | 'peck' | null;` et `export function actKind(atPortal: boolean, climbing: boolean, wordNear: boolean): ActKind` ; `Game.currentAct(): ActKind` (utilisé par la manette, tâche 3, et le guide, tâche 6).

- [ ] **Step 1: Tests**

```ts
expect(actKind(true, false, false)).toBe('portal');
expect(actKind(true, false, true)).toBe('portal');   // le portail passe avant
expect(actKind(false, false, true)).toBe('peck');
expect(actKind(false, false, false)).toBe(null);     // rien à faire : bouton caché
expect(actKind(false, true, true)).toBe(null);       // sur une échelle
```

- [ ] **Step 2:** `npm test -- act` → FAIL.
- [ ] **Step 3:** créer `act.ts`. `wordNear` = `pecks.canPeck(points)` avec les mêmes points que `peck()` (devant le bec, puis sous les pieds), calculé au plus toutes les 6 images. Au clavier, `E` sans rien à faire produit le petit nuage de neige actuel. Dans `Game`, un seul point lit `wasPressed('act')` : `'portal'` → `warp(this.atPortal)` (avec le cooldown existant), `'peck'` → `peck()`. Retirer la lecture de `'act'` dans `stepPortals` et de `'peck'` dans `update`.
- [ ] **Step 4:** `npm run check` → PASS (44 + nouveaux).

### Task 3: Manette tactile

**Files:**
- Create: `src/core/touch.ts` (logique pure), `src/ui/touchpad.ts` (DOM + pointeurs)
- Modify: `src/ui/layer.css`, `src/ui/layer.ts` (conteneur `pad`), `src/index.ts` (création, `detach` à l'arrêt), `src/game/game.ts` (`camera()` : marge basse)
- Test: `tests/touch.test.ts`

**Interfaces:**
- Consumes: `Input.press/release/releaseAll/onKey` (tâche 1), `Game.currentAct()` (tâche 2).
- Produces:
  - `export interface StickDirs { left: boolean; right: boolean; up: boolean; down: boolean }`
  - `export function stickToActions(dx: number, dy: number, radius: number): StickDirs` : rien sous 0,25 × rayon ; gauche/droite si `|dx| > 0,35 × rayon` ; haut/bas si `|dy| > 0,55 × rayon` (y vers le bas = `down`).
  - `export class TouchPad { constructor(container: HTMLElement, input: Input); attach(): void; detach(): void; get visible(): boolean; setAct(kind: ActKind): void; bottomInset(): number; pulse(button: 'stick' | 'jump' | 'act' | null): void }`
  - `Layer.pad: HTMLElement`.

- [ ] **Step 1: Tests**

```ts
expect(stickToActions(0, 0, 60)).toEqual({ left: false, right: false, up: false, down: false });
expect(stickToActions(10, 0, 60).right).toBe(false); // zone morte
expect(stickToActions(30, 0, 60)).toMatchObject({ right: true, left: false, down: false });
expect(stickToActions(-30, 40, 60)).toMatchObject({ left: true, down: true });
expect(stickToActions(0, -40, 60).up).toBe(true);
```

Plus, avec un `TouchPad` sur un conteneur jsdom et des `PointerEvent` simulés (ajouter `// @vitest-environment jsdom` en tête du fichier si jsdom est disponible ; sinon tester une classe pure `PadPointers` qui suit les pointeurs par `pointerId`) :
  - `pointercancel` sur le pointeur du stick → `input.isDown('left')` redevient `false` (Review Focus 1).
  - `window` `blur` → `releaseAll` appelé.
  - stick tenu + appui Saut avec un second `pointerId` → `left` et `jump` tous deux vrais.
  - `input.onKey()` → `visible === false` ; `pointerdown` suivant → `visible === true` (Review Focus 2).

- [ ] **Step 2:** `npm test -- touch` → FAIL.
- [ ] **Step 3:** implémenter. Visible au départ si `matchMedia('(pointer: coarse)').matches`, sinon au premier `touchstart` sur `window` (passif). Stick : `pointerdown` dans la moitié gauche basse de la manette, base centrée sous le doigt, rayon 60 px, capture du pointeur. Saut : 76 px, bas droite ; Action : 56 px au-dessus de Saut, `hidden` quand `setAct(null)`, icône portail ou bec. `preventDefault` sur les événements de la manette uniquement. `bottomInset()` = hauteur de la manette + 16 px si visible, sinon 0.
- [ ] **Step 4:** dans `Game.camera()`, la bande utile devient `window.innerHeight - topInset - pad.bottomInset()`. `Game` appelle `pad.setAct(this.currentAct())` à chaque image (seulement quand la valeur change).
- [ ] **Step 5:** `npm run check` → PASS.

### Task 4: Son synthétisé

**Files:**
- Create: `src/audio/sound.ts`, `src/core/storage.ts`
- Modify: `src/game/game.ts` (appels `sound.play`), `src/index.ts` (création au démarrage, `close()` à l'arrêt)
- Test: `tests/sound.test.ts`

**Interfaces:**
- Produces:
  - `src/core/storage.ts` : `export function readPref(key: string): string | null` et `export function writePref(key: string, value: string): void`, qui ne lèvent jamais d'exception (try/catch, repli sur une `Map` en mémoire).
  - `export type SoundName = 'jump' | 'flap' | 'wall' | 'land' | 'fish' | 'portal' | 'peck' | 'freeze' | 'step' | 'win' | 'ui';`
  - `export class Sound { constructor(make?: () => AudioContext | null); get muted(): boolean; setMuted(m: boolean): void; toggle(): boolean; unlock(): void; play(name: SoundName): void; suspend(): void; resume(): void; close(): void }`

- [ ] **Step 1: Tests**

```ts
it('remembers mute across instances', () => {
  const a = new Sound(() => null); a.setMuted(true);
  expect(new Sound(() => null).muted).toBe(true);
});
it('is on by default', () => { /* readPref('pxe-sound') null */ expect(new Sound(() => null).muted).toBe(false); });
it('never throws without Web Audio', () => {
  const s = new Sound(() => null);
  expect(() => { s.unlock(); s.play('fish'); s.suspend(); s.close(); }).not.toThrow();
});
it('storage falls back to memory when localStorage throws', () => {
  vi.stubGlobal('localStorage', { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } });
  writePref('k', 'v');
  expect(readPref('k')).toBe('v');
});
```

- [ ] **Step 2:** `npm test -- sound` → FAIL.
- [ ] **Step 3:** implémenter. Le contexte est créé dans `unlock()` (appelé au démarrage, qui suit un geste) ; `play` ne fait rien si coupé ou sans contexte. Chaque son = 1 ou 2 oscillateurs + enveloppe de gain, gain maître 0,25. `freeze` limité à 1 toutes les 150 ms. `win` = 4 notes montantes. Le choix est écrit en `pxe-sound` (`'on'`/`'off'`).
- [ ] **Step 4:** brancher dans `Game` : `jump`, `flap()`, `wallJump()`, atterrissage lourd (là où `fx.burst(..., 'snow')` existe), poisson, `warp()`, `peck()`, `freeze.freeze()` qui renvoie `true`, `win()`, boutons des panneaux. `setState('paused')` → `suspend()`, sortie de pause → `resume()` ; `visibilitychange` caché → `suspend()`. `wasPressed('sound')` → `toggle()` + toast « Son coupé » / « Son activé ».
- [ ] **Step 5:** `npm run check` → PASS.

### Task 5: Barre du jeu responsive, pause et son

**Files:**
- Modify: `src/ui/hud.ts`, `src/ui/layer.css`, `src/game/game.ts` (`syncHud`, constructeur)
- Test: `tests/hud.test.ts` (`formatTime` déjà là s'il existe ; sinon nouveau fichier)

**Interfaces:**
- Consumes: `Sound.toggle()` (tâche 4).
- Produces: `new Hud(container, { onPause: () => void; onSound: () => void })` ; `HudValues` gagne `muted: boolean` ; `export function takeoverLabel(p: number): string` → `` `Page conquise ${p} %` ``.

- [ ] **Step 1: Test** : `expect(takeoverLabel(37)).toBe('Page conquise 37 %')`.
- [ ] **Step 2:** `npm test -- hud` → FAIL.
- [ ] **Step 3:** la puce « H Aide » est remplacée par deux vrais boutons (`<button>`, 48 px) : ⏸ (`aria-label="Pause"`) et 🔊/🔇 (`aria-label="Couper le son"` / `"Activer le son"`). Sous 520 px de large (`@container` ou `@media`), le dock montre « 🐟 3/8 », le chrono, ⏸ et 🔊 ; la rangée des 8 poissons et l'objectif sont masqués. La jauge garde son texte via `takeoverLabel`. Avec la manette visible, le dock passe en haut de l'écran (sous la marge du header fixe).
- [ ] **Step 4:** `npm run check` → PASS.

### Task 6: Guide interactif et astuces

**Files:**
- Create: `src/ui/guide.ts`
- Modify: `src/game/game.ts` (événements), `src/ui/layer.css` (bulle)
- Test: `tests/guide.test.ts`

**Interfaces:**
- Consumes: `readPref/writePref` (tâche 4), `TouchPad.pulse/visible` (tâche 3).
- Produces:
  - `export type GuideStep = 'move' | 'jump' | 'fish' | 'climb';`
  - `export type GuideEvent = 'moved' | 'jumped' | 'fish' | 'allFish' | 'won';`
  - `export type TipId = 'link' | 'ladder' | 'wall' | 'stuck';`
  - `export class Guide { constructor(); get active(): boolean; get step(): GuideStep | null; start(force?: boolean): void; skip(): void; on(e: GuideEvent): boolean /* true si l'étape a avancé */; tip(id: TipId): boolean /* true la première fois seulement */; }`
  - `export function guideText(step: GuideStep, touch: boolean): string`, `export function tipText(id: TipId, touch: boolean): string`.

- [ ] **Step 1: Tests**

```ts
const g = new Guide(); g.start();
expect(g.step).toBe('move');
expect(g.on('jumped')).toBe(false);   // pas encore cette étape
expect(g.on('moved')).toBe(true);  expect(g.step).toBe('jump');
g.on('jumped'); expect(g.step).toBe('fish');
g.on('fish');   expect(g.step).toBe('climb');
g.on('allFish'); expect(g.active).toBe(false);
expect(new Guide().active).toBe(false); // pxe-guide-done écrit : pas de relance auto
const h = new Guide(); h.start(); expect(h.active).toBe(false); h.start(true); expect(h.active).toBe(true);
expect(h.tip('link')).toBe(true); expect(h.tip('link')).toBe(false);
expect(guideText('jump', true)).toContain('Saut');
expect(guideText('jump', false)).toContain('Espace');
```

Plus : avec `localStorage` qui lève une exception, `start()` puis `on(...)` ne lèvent pas (Review Focus 3).

- [ ] **Step 2:** `npm test -- guide` → FAIL.
- [ ] **Step 3:** implémenter. Textes (français, courts) :
  - `move` : « Bouge avec ← → » / « Glisse le pouce à gauche pour bouger ».
  - `jump` : « Saute avec Espace. En l'air, appuie encore : il bat des ailes ! » / version « bouton Saut ».
  - `fish` : « Mange un poisson : la flèche montre le plus proche ».
  - `climb` : « Monte jusqu'au grand titre pour planter ton drapeau ».
  - Astuces : `link` « Sur un lien, Agir (E) te téléporte », `ladder` « Une liste, c'est une échelle : monte avec ↑ », `wall` « Contre un bord, saute : tu grimpes ! », `stuck` « Bloqué ? Les rebords de glace t'aident à monter ».
- [ ] **Step 4:** brancher dans `Game` : `moved` après 1,5 H parcourus, `jumped` au premier saut, `fish` / `allFish` / `won` à ces moments, `tip('link')` à la première entrée sur un portail, `ladder` au premier contact avec une échelle, `wall` au premier `wallTouch` non nul, `stuck` après 10 s sans prise de hauteur. La bulle (UI, `aria-live`) est placée au-dessus du pingouin en coordonnées écran, avec « Passer le guide ». `TouchPad.pulse('stick' | 'jump')` selon l'étape. Les toasts actuels qui doublent le guide (« Monte vers le haut… ») ne s'affichent pas pendant le guide. Son `step` à chaque étape réussie.
- [ ] **Step 5:** `npm run check` → PASS.

### Task 7: Histoire, panneaux et menu pause

**Files:**
- Create: `src/ui/story.ts`
- Modify: `src/ui/panels.ts` (`rulesHtml` → `helpHtml(touch: boolean, tips: TipId[])`), `src/game/game.ts` (`showIntro`, `showPause`, `win`), `src/ui/layer.css`

**Interfaces:**
- Consumes: `Guide.start(true)` (tâche 6), `Sound` (tâche 4), `TouchPad.visible` (tâche 3).
- Produces: `export const STORY: readonly string[]` (3 cartes) ; `export const ENDING: string`.

- [ ] **Step 1:** `STORY` reprend mot pour mot les 3 phrases de la section 1 de la spec ; `ENDING` = « Le pingouin a pris la page. Il reviendra… sur la prochaine. »
- [ ] **Step 2:** intro = carrousel des 3 cartes : « Suivant » (`Entrée`, Saut, toucher), « Passer » toujours visible ; la dernière carte a « Jouer ». Puis le guide démarre (`guide.start()`).
- [ ] **Step 3:** menu pause : Reprendre, Revoir le guide, Rayons X, Son (état), Recommencer, Quitter ; plus la carte d'aide `helpHtml` (3 commandes adaptées à l'appareil + astuces déjà vues). `H` ouvre ce menu.
- [ ] **Step 4:** bulles du pingouin pendant la partie (une fois chacune, réutilisent la bulle du guide de la tâche 6, 2,5 s) : premier poisson « Miam ! Encore {n}. », premier portail « Hop, un raccourci ! », dernier poisson « Le titre, maintenant ! ». Jamais en même temps qu'une étape du guide : la bulle du guide est prioritaire.
- [ ] **Step 5:** fin : titre « Page conquise ! », poissons, temps, « Page conquise N % », `ENDING`, Rejouer / Quitter.
- [ ] **Step 6:** panneaux : `width: min(92vw, 520px)`, `max-height: 90dvh`, défilement interne ; en paysage court (`max-height: 430px`), deux colonnes. `npm run check` → PASS.

### Task 8: Identité visuelle, correctif de débordement, docs et vérification

**Files:**
- Modify: `src/ui/sprites.ts`, `src/entities/penguin.ts`, `src/ui/layer.css`, `src/ui/fx.ts`, `src/game/game.ts` (`win`), `README.md`, `docs/DESIGN.md`

- [ ] **Step 1:** pingouin : clignement au repos (toutes les 3–5 s), écharpe qui flotte selon `vx`, petit bond `joy` au poisson (nouvel `Anim`). Poissons : scintillement. Compteur : l'icône « avale » le poisson. Fin : givre qui balaie la page (calque monde) + confettis de neige (`fx` kind `confetti`). Tout est coupé en mouvement réduit.
- [ ] **Step 2:** barre horizontale à 1280 px : la reproduire au MCP (`scrollWidth > clientWidth` pendant la partie), trouver l'élément qui déborde (calque monde ou interface), corriger à la source.
- [ ] **Step 3:** README (tableau clavier + tactile, son, guide), `docs/DESIGN.md` (section courte sur cette refonte).
- [ ] **Step 4:** `npm run check`, `npm run build`, `npm run build:lib` → OK ; poignée de debug absente des deux builds.
- [ ] **Step 5:** MCP, captures regardées :
  - 390×844 en tactile émulé (`hasTouch`) : intro, guide, une partie au doigt jusqu'à la victoire ;
  - rotation 390×844 → 844×390 en pleine partie : manette replacée, pingouin visible (Review Focus 5) ;
  - 320×568, 768×1024, 1280×800, 1920×1080 : panneaux, barre, aucun `scrollWidth > clientWidth` ;
  - aucun défilement ni zoom quand on touche la manette ; 60 images/s ; aucune erreur console ;
  - page hôte avec `dist-lib` : jeu arrêté = page intacte.
- [ ] **Step 6:** rapport en français, fichiers, problèmes restants, commandes Git ; attendre.
