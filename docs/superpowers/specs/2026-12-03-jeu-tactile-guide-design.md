# Refonte du jeu : créatif, jouable sur tout appareil, avec un guide

Date : 2026-12-03. Statut : approuvé (avec le son ajouté).

## Intention

Faire le meilleur jeu possible pour le défi « Le pingouin prend la page ! ».
Le brief demande trois choses : raconter une histoire pour « notre pingouin »,
vivre dans la page HTML de l'app principale, et détourner les éléments HTML
de la page en éléments de jeu. Le jeu actuel répond aux deux dernières, mais :

- il ne se joue qu'au clavier : sur téléphone et tablette, il est injouable ;
- il a trop de commandes (10 lignes d'aide, 3 rôles sur `Espace`) ;
- l'histoire tient en une phrase et le joueur doit lire une liste de touches
  avant de jouer.

But : un jeu qu'on comprend en jouant, sur n'importe quel appareil, avec une
histoire courte et une identité visuelle forte.

## Objectifs

1. **Jouable partout** : ordinateur (clavier), téléphone et tablette (tactile),
   portrait et paysage, de 320 px de large à l'écran large.
2. **Trois commandes** : se déplacer, sauter, agir. Le reste en découle.
3. **Un guide qui fait jouer** : le joueur apprend en faisant, étape par
   étape, avec les touches ou les boutons de son appareil.
4. **Une histoire** : une intro courte et une fin qui racontent ce que fait le
   pingouin dans la page, liées au thème (le pingouin prend la page).
5. **Créatif** : identité visuelle cohérente (pingouin, poissons, drapeau,
   glace, interface), des moments forts (arrivée, poisson, page conquise).

## Hors objectifs

- Aucune nouvelle mécanique de jeu (ponts tapés et interrupteurs restent
  reportés). Seules les commandes sont regroupées.
- Pas de changement du style de la page hôte : on ne dessine que dans les
  calques du jeu (amendement 1 maintenu).

## Anti-objectifs (échec même si « ça marche »)

- Des boutons tactiles qui cachent le pingouin ou l'endroit où il doit aller.
- Un guide qu'on doit lire en entier avant de jouer, ou qu'on ne peut pas
  passer.
- Une page qui défile ou zoome toute seule quand on touche les boutons.
- Un jeu plus lent : il doit rester à 60 images/s sur téléphone moyen.
- Le jeu qui gêne l'app hôte quand il est arrêté.

## Contraintes

- Vite, TypeScript, DOM natif, aucune dépendance d'exécution. Textes en
  français. Licence MIT.
- Intégrable dans l'app principale (`dist-lib`, `PenguinExe.start({ root })`),
  calques en shadow DOM, aucune mutation du DOM hôte.
- Accessibilité : focus visible, `prefers-reduced-motion` respecté, messages
  annoncés (`aria-live`), cibles tactiles d'au moins 48 px.
- Amendements existants : pas de capture de touches dans les champs
  éditables, éléments fixed/sticky exclus du niveau, etc.

## Approches considérées

- **A. Manette à l'écran + 3 commandes partout** (choisie par l'utilisateur).
  Stick ou flèches à gauche, gros bouton Saut à droite, bouton Action qui
  n'apparaît que quand il sert. Vrai jeu de plateforme, même ressenti au
  doigt et au clavier, toutes les mécaniques existantes gardées. Inconvénient :
  les boutons couvrent un peu le bas de l'écran.
- **B. Toucher pour aller** : le pingouin va seul là où on touche. Simple et
  original, mais on ne contrôle plus vraiment le pingouin, et c'est le plus de
  travail. Écartée.
- **C. Gestes** (garder le doigt à gauche/droite, glisser pour sauter) : rien
  à l'écran, mais les gestes sont à deviner et les sauts précis difficiles.
  Écartée.

## Conception

### 1. Histoire

Le pingouin est un programme échappé, `pingouin.exe`, qui s'est glissé dans la
page. Il veut la prendre : chaque élément où il se pose gèle, et il doit
planter son drapeau sur le grand titre.

- **Intro** (3 cartes courtes, une phrase chacune, bouton « Passer » toujours
  visible, `Entrée` / toucher pour avancer) :
  1. « Un pingouin s'est échappé de son fichier… »
  2. « …et il a atterri en bas de cette page. Les titres, les listes, les
     boutons : tout lui sert de banquise. »
  3. « Aide-le à manger les 8 poissons cachés dans le texte, puis à planter
     son drapeau sur le grand titre. »
- **Pendant la partie** : petites bulles du pingouin aux moments clés (premier
  poisson, premier lien, dernier poisson), une fois chacune.
- **Fin** : « Page conquise ! » avec la part de page gelée, le temps, les
  poissons, et une dernière phrase du pingouin. Boutons « Rejouer » et
  « Quitter ».
- La jauge « page gelée » devient **« Page conquise »** : c'est le fil de
  l'histoire (le pingouin prend la page), avec un libellé clair.

### 2. Commandes

| Commande | Clavier | Tactile |
|---|---|---|
| Se déplacer | `←` `→` / `A` `D` (`Q` `D` en AZERTY) | stick à gauche |
| Sauter | `Espace` / `↑` / `W` | bouton Saut |
| Battre des ailes | `Espace` en l'air | Saut en l'air |
| Saut mural | `Espace` contre un bloc | Saut contre un bloc |
| Grimper une liste | `↑` `↓` | stick haut / bas |
| Descendre d'une ligne | `↓` / `S` | stick vers le bas |
| Agir | `E` | bouton Action (seulement s'il sert) |
| Pause / menu | `Échap` | bouton ⏸ |
| Son | `M` | bouton 🔊 |

- **Agir** regroupe portail et picorage : sur un lien, le pingouin prend le
  portail ; ailleurs, il picore le mot devant lui. `F` disparaît.
- **Rayons X** passent dans le menu pause (bouton). `X` reste un raccourci
  clavier, non montré dans le guide.
- `H` (aide) et `R` (recommencer) passent dans le menu pause ; les touches
  restent comme raccourcis.

### 3. Manette tactile

- Affichée quand l'appareil est tactile (`pointer: coarse`, ou premier
  `touchstart`), cachée au premier appui clavier. Elle vit dans le calque
  d'interface (shadow DOM), position fixe.
- **Stick** (bas gauche) : zone de 120 px environ ; le pouce se pose n'importe
  où dans la moitié gauche basse, le stick apparaît sous le doigt. Gauche /
  droite au-delà d'un petit seuil ; haut / bas pour les listes et descendre.
- **Saut** (bas droite) : 72 px minimum. Maintenir = saut plus haut, comme au
  clavier.
- **Action** (au-dessus de Saut, plus petit) : n'apparaît que sur un lien ou
  près d'un mot à picorer ; son icône dit ce qu'il fera (portail ou bec).
- **⏸** en haut à droite, dans la barre du jeu.
- Multi-touch : stick et Saut en même temps. `touch-action: none` et
  `preventDefault` sur la manette seulement : pas de défilement ni de zoom
  quand on la touche. Le reste de la page garde ses gestes.
- Marges `env(safe-area-inset-*)` pour les encoches et la barre d'accueil.
- La caméra tient compte de la manette : le pingouin reste au-dessus d'elle
  (même principe que la marge du header fixe).
- Les entrées tactiles alimentent le même objet `Input` que le clavier : la
  logique du jeu ne change pas.

### 4. Guide

- Au premier lancement (mémorisé en `localStorage`), après l'intro, 4 étapes
  pendant la partie, une à la fois, dans une bulle près du pingouin, avec les
  touches ou les boutons de l'appareil (le bouton concerné pulse) :
  1. « Bouge » → réussi après quelques pas.
  2. « Saute » → réussi au premier saut ; ajoute « encore en l'air : bats des
     ailes ».
  3. « Mange un poisson » → une flèche montre le plus proche ; réussi au
     premier poisson.
  4. « Monte jusqu'au titre » → réussi quand tous les poissons sont mangés,
     puis « Plante ton drapeau ».
- Chaque étape a un « Passer le guide ». Le guide se relance depuis le menu
  pause (« Revoir le guide »).
- **Astuces au bon moment**, une seule fois chacune : premier lien (« Agir :
  prendre le portail »), première liste (« Monte la liste »), premier bord de
  bloc (« Saute contre le bord pour grimper »), pingouin bloqué 10 s
  (« Les rebords de glace t'aident à monter »).
- L'aide (menu pause) devient une carte simple : les 3 commandes, adaptées à
  l'appareil, plus les astuces déjà vues.

### 5. Responsive

- Barre du jeu compacte sous 520 px : « 🐟 3/8 », chrono, ⏸ ; la rangée des 8
  poissons et l'objectif seulement sur grand écran.
- Panneaux (intro, pause, fin) : largeur max `min(92vw, 520px)`, hauteur max
  `90dvh` avec défilement interne ; texte lisible à 320 px.
- Paysage téléphone (hauteur ≤ 430 px) : panneaux en deux colonnes, manette
  plus basse et plus petite.
- Testé à : 320×568, 390×844, 844×390, 768×1024, 1024×768, 1280×800, 1920×1080.

### 6. Identité visuelle

- Direction : « banquise numérique » : bleus glacier, blanc de neige, un
  accent chaud (orange des poissons et du bec), contours épais et ronds,
  ombres franches (déjà amorcé ; on l'unifie).
- Pingouin : animations plus expressives (clignement au repos, écharpe qui
  flotte, petit saut de joie au poisson), même taille relative à la ligne.
- Poissons : léger scintillement, compteur qui « avale » le poisson.
- Moment fort de fin : le drapeau se plante, le givre court sur la page,
  confettis de neige (désactivés en mouvement réduit).
- Typographie : celle de l'hôte pour la page ; pour l'interface, la police
  système, avec poids et tailles fixés (aucune police web dans le moteur).

### 7. Son

- Sons **synthétisés** avec Web Audio (oscillateurs et enveloppes) : aucun
  fichier audio, aucune dépendance, le moteur reste un seul fichier.
- Le contexte audio ne démarre qu'après un geste du joueur (lancer le jeu),
  comme l'exigent les navigateurs.
- Sons courts et doux : saut, battement d'ailes, saut mural, atterrissage
  lourd, poisson mangé, portail, picorage, élément gelé (discret, limité en
  fréquence), étape du guide réussie, drapeau planté (petite mélodie de
  victoire), boutons de l'interface.
- Bouton son 🔊 / 🔇 dans la barre du jeu et dans le menu pause, touche `M`.
  Choix mémorisé en `localStorage` (`pxe-sound`). Son activé par défaut,
  volume modéré.
- Coupé quand le jeu est en pause, quand l'onglet est caché, et à l'arrêt du
  jeu (contexte fermé).

### 8. Correctif inclus

- Une barre de défilement horizontale apparaît pendant la partie à 1280 px :
  trouver d'où elle vient (calque monde ou interface) et la supprimer.

## Ce qui est laissé au constructeur

- Tailles exactes, seuil du stick, timings des animations, texte final des
  bulles (dans l'esprit ci-dessus).
- Découpage du code (nouveau `src/core/touch.ts`, `src/ui/guide.ts`,
  `src/ui/story.ts` proposés).

## Vérification

- `npm run check`, les deux builds.
- Tests unitaires : correspondance stick → actions, Agir (portail vs
  picorage), progression du guide, réglage du son mémorisé.
- Navigateur (MCP) avec émulation tactile : une partie complète au doigt à
  390×844 et 844×390, une au clavier à 1280×800 ; captures regardées ; aucun
  défilement ni zoom parasite ; 60 images/s ; aucune erreur console.
- Intégration : page hôte avec `dist-lib`, jeu arrêté = page intacte.

## Choix faits par Claude (à vérifier)

- Stick plutôt que flèches pour le tactile : il gère aussi les listes et la
  descente sans boutons de plus.
- `F` fusionné dans `E` (Agir) ; rayons X, aide et recommencer dans le menu.
- Intro de 3 cartes, textes ci-dessus.
- Guide mémorisé en `localStorage` (clé `pxe-guide-done`).
- Son synthétisé (Web Audio), activé par défaut, touche `M`.
