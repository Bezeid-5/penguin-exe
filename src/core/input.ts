/**
 * Keyboard input for the game.
 *
 * - Keys are matched on `KeyboardEvent.code` (physical position), so WASD on a
 *   QWERTY keyboard is ZQSD on an AZERTY one, with no extra mapping.
 * - Design amendment 5: keys are never captured while focus is in an editable
 *   field (input, textarea, select, contenteditable), including the game's own
 *   shadow-DOM inputs. The host page keeps working normally.
 * - preventDefault is called only for game keys, only while enabled, so Space
 *   and the arrows do not scroll the page during play.
 */

export type Action =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'jump'
  | 'act'
  | 'xray'
  | 'sound'
  | 'pause'
  | 'restart'
  | 'confirm'
  | 'help';

export const KEYMAP: Readonly<Record<string, Action>> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  Space: 'jump',
  KeyE: 'act',
  KeyX: 'xray',
  KeyM: 'sound',
  Escape: 'pause',
  KeyR: 'restart',
  Enter: 'confirm',
  NumpadEnter: 'confirm',
  KeyH: 'help',
};

interface MaybeEditable {
  tagName?: unknown;
  isContentEditable?: unknown;
}

/** True if keyboard events from this target belong to text entry, not to the game. */
export function isEditableTarget(target: EventTarget | null | undefined): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as MaybeEditable;
  if (el.isContentEditable === true) return true;
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

/** Innermost real target, looking through shadow roots (event.target is retargeted to the host). */
export function deepTarget(event: Event): EventTarget | null {
  const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
  return path[0] ?? event.target;
}

export class Input {
  private readonly down = new Set<Action>();
  private readonly pressed = new Set<Action>();
  private enabled = false;
  /** Called on every game key press: the touch pad hides when the keyboard is used. */
  onKey?: () => void;

  /**
   * @param ignore Targets whose keys stay native, e.g. the game's own panel
   *   buttons, so Tab + Enter/Space work on them as on any button.
   */
  constructor(private readonly ignore: (target: EventTarget | null) => boolean = () => false) {}

  attach(): void {
    if (this.enabled) return;
    this.enabled = true;
    window.addEventListener('keydown', this.onKeyDown, true);
    window.addEventListener('keyup', this.onKeyUp, true);
    window.addEventListener('blur', this.clear);
  }

  detach(): void {
    if (!this.enabled) return;
    this.enabled = false;
    window.removeEventListener('keydown', this.onKeyDown, true);
    window.removeEventListener('keyup', this.onKeyUp, true);
    window.removeEventListener('blur', this.clear);
    this.clear();
  }

  isDown(action: Action): boolean {
    return this.down.has(action);
  }

  /** True only on the first step after the key went down. */
  wasPressed(action: Action): boolean {
    return this.pressed.has(action);
  }

  /** Virtual input (touch pad): same as a key going down. */
  press(action: Action): void {
    if (!this.down.has(action)) this.pressed.add(action);
    this.down.add(action);
  }

  /** Virtual input (touch pad): same as a key going up. */
  release(action: Action): void {
    this.down.delete(action);
  }

  releaseAll(): void {
    this.clear();
  }

  /** Call once per fixed step, after the game has read the input. */
  endStep(): void {
    this.pressed.clear();
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    const action = KEYMAP[event.code];
    if (!action || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = deepTarget(event);
    if (isEditableTarget(target) || this.ignore(target)) return;
    event.preventDefault();
    this.onKey?.();
    if (!event.repeat && !this.down.has(action)) this.pressed.add(action);
    this.down.add(action);
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    const action = KEYMAP[event.code];
    if (!action) return;
    this.down.delete(action);
    // Some browsers activate a focused button on Space *release*.
    const target = deepTarget(event);
    if (!isEditableTarget(target) && !this.ignore(target)) event.preventDefault();
  };

  private readonly clear = (): void => {
    this.down.clear();
    this.pressed.clear();
  };
}
