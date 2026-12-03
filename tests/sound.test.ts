import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Sound } from '../src/audio/sound';
import { readPref, resetPrefsForTest, writePref } from '../src/core/storage';

/** A working localStorage stand-in (the Node test environment has none). */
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

describe('Sound', () => {
  it('is on by default', () => {
    expect(new Sound(() => null).muted).toBe(false);
  });

  it('remembers mute across instances', () => {
    new Sound(() => null).setMuted(true);
    expect(new Sound(() => null).muted).toBe(true);
    expect(localStorage.getItem('pxe-sound')).toBe('off');
  });

  it('toggle flips and returns the new muted state', () => {
    const s = new Sound(() => null);
    expect(s.toggle()).toBe(true);
    expect(s.toggle()).toBe(false);
  });

  it('never throws without Web Audio (Review Focus 4)', () => {
    const s = new Sound(() => null);
    expect(() => {
      s.unlock();
      s.play('fish');
      s.suspend();
      s.resume();
      s.close();
    }).not.toThrow();
  });

  it('never throws when creating the audio context fails', () => {
    const s = new Sound(() => {
      throw new Error('blocked');
    });
    expect(() => {
      s.unlock();
      s.play('win');
    }).not.toThrow();
  });
});

describe('prefs storage (Review Focus 3)', () => {
  it('falls back to memory when localStorage throws', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    });
    expect(() => writePref('k', 'v')).not.toThrow();
    expect(readPref('k')).toBe('v');
  });

  it('reads what was written', () => {
    writePref('a', '1');
    expect(readPref('a')).toBe('1');
    expect(readPref('missing')).toBe(null);
  });
});
