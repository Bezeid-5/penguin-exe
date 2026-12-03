/**
 * The story (French): pingouin.exe, a runaway program, lands at the bottom of
 * the page and takes it over. Three short intro cards, and a last line on the
 * win screen.
 */
export const STORY: readonly string[] = [
  'Un pingouin s’est échappé de son fichier…',
  '…et il a atterri en bas de cette page. Les titres, les listes, les boutons : tout lui sert de banquise.',
  'Aide-le à manger les 8 poissons cachés dans le texte, puis à planter son drapeau sur le grand titre.',
];

/** Title of each intro card. */
export const STORY_TITLES: readonly string[] = ['Alerte : pingouin.exe', 'Atterrissage', 'Ta mission'];

export const ENDING = 'Le pingouin a pris la page. Il reviendra… sur la prochaine.';

/** What the penguin says, once per game, at key moments. */
export const SAYINGS = {
  firstFish: (left: number) => `Miam ! Encore ${left}.`,
  firstPortal: 'Hop, un raccourci !',
  lastFish: 'Le titre, maintenant !',
} as const;
