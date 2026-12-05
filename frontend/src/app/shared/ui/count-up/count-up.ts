import { DestroyRef, Directive, ElementRef, effect, inject, input } from '@angular/core';

const reduceMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Animates a number from its previous value to the new one (ease-out, ~0.9s)
 * and writes it through `svCountUpFormat`.
 *
 *   <span [svCountUp]="d.salesMonth" [svCountUpFormat]="money"></span>
 */
@Directive({ selector: '[svCountUp]' })
export class CountUp {
  readonly svCountUp = input<number | null | undefined>(0);
  readonly svCountUpFormat = input<(n: number) => string>((n) => Math.round(n).toLocaleString('es-CO'));
  readonly svCountUpDuration = input(900);

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private current = 0;
  private frame = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
    effect(() => this.animate(Number(this.svCountUp() ?? 0)));
  }

  private animate(target: number): void {
    const format = this.svCountUpFormat();
    cancelAnimationFrame(this.frame);
    const from = this.current;
    if (reduceMotion() || from === target) {
      this.current = target;
      this.el.textContent = format(target);
      return;
    }
    const duration = this.svCountUpDuration();
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      this.current = from + (target - from) * eased;
      this.el.textContent = format(t === 1 ? target : this.current);
      if (t < 1) this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }
}
