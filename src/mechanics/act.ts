/**
 * The Action button (`E`, or the touch pad's Action) does one thing at a time:
 * on a link it takes the portal, next to a word it pecks it. With nothing in
 * reach (or on a ladder) there is no action, and the touch button hides.
 */
export type ActKind = 'portal' | 'peck' | null;

export function actKind(atPortal: boolean, climbing: boolean, wordNear: boolean): ActKind {
  if (climbing) return null;
  if (atPortal) return 'portal';
  return wordNear ? 'peck' : null;
}
