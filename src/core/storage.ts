/**
 * Small saved preferences (sound on/off, guide seen). localStorage can be
 * missing or throw (private browsing, sandboxed iframe, storage full): then
 * values live in memory for this page, and nothing throws.
 */
const memory = new Map<string, string>();

export function readPref(key: string): string | null {
  try {
    const v = localStorage.getItem(key);
    if (v !== null) return v;
  } catch {
    // fall through to memory
  }
  return memory.get(key) ?? null;
}

export function writePref(key: string, value: string): void {
  memory.set(key, value);
  try {
    localStorage.setItem(key, value);
  } catch {
    // memory only
  }
}

/** Tests only: forget the in-memory values. */
export function resetPrefsForTest(): void {
  memory.clear();
}
