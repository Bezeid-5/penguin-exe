import { describe, expect, it } from 'vitest';
import { actKind } from '../src/mechanics/act';

describe('actKind: one Action button, portal or peck', () => {
  it('takes the portal on a link, even next to a word', () => {
    expect(actKind(true, false, false)).toBe('portal');
    expect(actKind(true, false, true)).toBe('portal');
  });

  it('pecks a word in reach', () => {
    expect(actKind(false, false, true)).toBe('peck');
  });

  it('does nothing (button hidden) with nothing in reach or on a ladder', () => {
    expect(actKind(false, false, false)).toBe(null);
    expect(actKind(false, true, true)).toBe(null);
    expect(actKind(true, true, false)).toBe(null);
  });
});
