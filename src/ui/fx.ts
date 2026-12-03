/**
 * Small particle effects in the world layer (document px): snow puff on a hard
 * landing, sparkles when a fish is caught, a ring for portals. Each effect
 * removes itself; with reduced motion, nothing is drawn.
 */
export type FxKind = 'snow' | 'sparkle' | 'warp' | 'debris' | 'confetti';

export class Fx {
  private readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private readonly container: HTMLElement) {}

  burst(x: number, y: number, kind: FxKind): void {
    if (this.reduced) return;
    const root = document.createElement('div');
    root.className = `fx fx-${kind}`;
    root.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    if (kind === 'warp') {
      root.append(document.createElement('i'));
    } else if (kind === 'confetti') {
      // Win: snow and ice confetti in a wide upward fan, falling slowly.
      for (let i = 0; i < 28; i++) {
        const p = document.createElement('i');
        const angle = Math.PI * (1.08 + (0.84 * i) / 27);
        const dist = 70 + ((i * 37) % 90);
        p.style.setProperty('--dx', `${(Math.cos(angle) * dist).toFixed(1)}px`);
        p.style.setProperty('--dy', `${(Math.sin(angle) * dist * 0.9).toFixed(1)}px`);
        p.style.animationDelay = `${(i % 5) * 40}ms`;
        p.dataset.c = String(i % 4);
        root.append(p);
      }
    } else {
      const n = kind === 'sparkle' ? 8 : 6;
      for (let i = 0; i < n; i++) {
        const p = document.createElement('i');
        // snow: upward fan; debris: chips falling down and out; sparkle: ring.
        const angle =
          kind === 'snow' ? Math.PI * (1 + (i + 0.5) / n)
          : kind === 'debris' ? Math.PI * (0.15 + (0.7 * (i + 0.5)) / n)
          : (2 * Math.PI * i) / n;
        const dist = kind === 'sparkle' ? 22 : kind === 'debris' ? 18 + (i % 3) * 8 : 14 + (i % 3) * 5;
        p.style.setProperty('--dx', `${(Math.cos(angle) * dist).toFixed(1)}px`);
        p.style.setProperty('--dy', `${(Math.sin(angle) * dist).toFixed(1)}px`);
        root.append(p);
      }
    }
    this.container.append(root);
    window.setTimeout(() => root.remove(), kind === 'confetti' ? 1700 : 700);
  }
}
