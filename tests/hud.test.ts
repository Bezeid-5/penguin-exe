import { describe, expect, it } from 'vitest';
import { formatTime, takeoverLabel } from '../src/ui/hud';

describe('hud labels', () => {
  it('names the frozen share "Page conquise"', () => {
    expect(takeoverLabel(37)).toBe('Page conquise 37 %');
  });

  it('formats time as m:ss', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(75.9)).toBe('1:15');
  });
});
