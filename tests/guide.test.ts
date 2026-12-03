import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetPrefsForTest } from '../src/core/storage';
import { Guide, guideText, tipText } from '../src/ui/guide';

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  } as Storage;
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  resetPrefsForTest();
});
afterEach(() => vi.unstubAllGlobals());

describe('Guide', () => {
  it('walks through move, jump, fish, climb, then ends', () => {
    const g = new Guide();
    g.start();
    expect(g.step).toBe('move');
    expect(g.on('jumped')).toBe(false); // not this step yet
    expect(g.on('moved')).toBe(true);
    expect(g.step).toBe('jump');
    g.on('jumped');
    expect(g.step).toBe('fish');
    g.on('fish');
    expect(g.step).toBe('climb');
    g.on('allFish');
    expect(g.active).toBe(false);
    expect(g.step).toBe(null);
  });

  it('does not start again once done, unless forced', () => {
    const g = new Guide();
    g.start();
    g.skip();
    const h = new Guide();
    h.start();
    expect(h.active).toBe(false);
    h.start(true);
    expect(h.active).toBe(true);
    expect(h.step).toBe('move');
  });

  it('winning ends the guide', () => {
    const g = new Guide();
    g.start();
    g.on('won');
    expect(g.active).toBe(false);
  });

  it('gives each tip once', () => {
    const g = new Guide();
    expect(g.tip('link')).toBe(true);
    expect(g.tip('link')).toBe(false);
    expect(g.seenTips()).toEqual(['link']);
  });

  it('words steps for the device', () => {
    expect(guideText('jump', true)).toContain('Saut');
    expect(guideText('jump', false)).toContain('Espace');
    expect(tipText('link', true)).toContain('Portail');
    expect(tipText('link', false)).toContain('E');
  });

  it('works when localStorage throws (Review Focus 3)', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    });
    const g = new Guide();
    expect(() => {
      g.start();
      g.on('moved');
      g.skip();
    }).not.toThrow();
    expect(new Guide().active).toBe(false);
  });
});
