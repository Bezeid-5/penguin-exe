import { describe, expect, it } from 'vitest';
import { deepTarget, Input, isEditableTarget, KEYMAP } from '../src/core/input';

// Plain objects stand in for DOM elements: the check is duck-typed on purpose,
// so it also works across realms (iframes) and in this Node test environment.
const el = (tagName: string, isContentEditable = false) =>
  ({ tagName, isContentEditable }) as unknown as EventTarget;

describe('isEditableTarget (design amendment 5)', () => {
  it.each(['INPUT', 'input', 'TEXTAREA', 'SELECT'])('treats %s as editable', (tag) => {
    expect(isEditableTarget(el(tag))).toBe(true);
  });

  it('treats contenteditable as editable', () => {
    expect(isEditableTarget(el('DIV', true))).toBe(true);
  });

  it.each(['BODY', 'BUTTON', 'A', 'P'])('does not treat %s as editable', (tag) => {
    expect(isEditableTarget(el(tag))).toBe(false);
  });

  it('handles null and non-elements', () => {
    expect(isEditableTarget(null)).toBe(false);
    expect(isEditableTarget(undefined)).toBe(false);
    expect(isEditableTarget({} as EventTarget)).toBe(false);
  });
});

describe('deepTarget', () => {
  it('returns the innermost element of the composed path (shadow DOM)', () => {
    const inner = el('INPUT');
    const host = el('DIV');
    const event = { target: host, composedPath: () => [inner, host] } as unknown as Event;
    expect(deepTarget(event)).toBe(inner);
  });

  it('falls back to event.target', () => {
    const host = el('DIV');
    const event = { target: host, composedPath: () => [] } as unknown as Event;
    expect(deepTarget(event)).toBe(host);
  });
});

describe('KEYMAP', () => {
  it('maps arrows and physical WASD to the same actions', () => {
    expect(KEYMAP.ArrowLeft).toBe(KEYMAP.KeyA);
    expect(KEYMAP.ArrowRight).toBe(KEYMAP.KeyD);
    expect(KEYMAP.Space).toBe('jump');
  });
});

describe('three commands and virtual input', () => {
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
    i.press('left');
    i.press('jump');
    i.releaseAll();
    expect(i.isDown('left')).toBe(false);
    expect(i.wasPressed('jump')).toBe(false);
  });
});
