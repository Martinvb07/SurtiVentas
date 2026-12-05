import { BreakpointObserver } from '@angular/cdk/layout';
import { Injectable, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';

/**
 * Screen-size state for the shell:
 *  - compact (< 1024px): the sidebar becomes a drawer opened from the topbar;
 *  - phone (< 640px): a bottom navigation bar appears and tables turn into cards.
 */
@Injectable({ providedIn: 'root' })
export class LayoutService {
  private readonly bp = inject(BreakpointObserver);

  readonly compact = toSignal(this.bp.observe('(max-width: 1023.98px)').pipe(map((s) => s.matches)), {
    initialValue: typeof matchMedia === 'function' && matchMedia('(max-width: 1023.98px)').matches,
  });
  readonly phone = toSignal(this.bp.observe('(max-width: 639.98px)').pipe(map((s) => s.matches)), {
    initialValue: typeof matchMedia === 'function' && matchMedia('(max-width: 639.98px)').matches,
  });

  readonly drawerOpen = signal(false);

  constructor() {
    // Close the drawer after navigating and when growing back to desktop.
    inject(Router)
      .events.pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => this.drawerOpen.set(false));
    effect(() => {
      if (!this.compact()) this.drawerOpen.set(false);
    });
  }

  toggleDrawer(): void {
    this.drawerOpen.update((v) => !v);
  }
}
