import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatBadgeModule } from '@angular/material/badge';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { ConnectivityService } from '../../../core/offline/connectivity.service';
import { OrderOutboxService } from '../../../core/offline/order-outbox.service';
import { NotificationService } from '../../../core/realtime/notification.service';
import { NAV_SECTIONS, NavLeaf, isNavGroup } from '../sidebar/nav-config';

/** Every navigable page with the sidebar section it belongs to. */
const PAGES: { section: string; leaf: NavLeaf }[] = NAV_SECTIONS.flatMap((section) =>
  section.entries.flatMap((entry) =>
    (isNavGroup(entry) ? entry.items : [entry]).map((leaf) => ({ section: section.label, leaf })),
  ),
);

@Component({
  selector: 'app-topbar',
  imports: [CurrencyPipe, DatePipe, MatIconModule, MatBadgeModule, MatButtonModule, MatMenuModule],
  templateUrl: './topbar.html',
  styleUrl: './topbar.scss',
})
export class Topbar {
  protected readonly notifications = inject(NotificationService);
  protected readonly connectivity = inject(ConnectivityService);
  protected readonly outbox = inject(OrderOutboxService);

  private readonly url = toSignal(
    inject(Router).events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
      startWith(inject(Router).url),
    ),
    { initialValue: '/app' },
  );

  /** Title + breadcrumb of the current page, from the sidebar's own config. */
  protected readonly page = computed(() => {
    const path = this.url().split(/[?#]/)[0];
    const match = PAGES.filter(
      ({ leaf }) => path === leaf.route || (leaf.route !== '/app' && path.startsWith(leaf.route + '/')),
    ).sort((a, b) => b.leaf.route.length - a.leaf.route.length)[0];
    if (match) return { section: match.section, title: match.leaf.label, icon: match.leaf.icon };
    if (path.startsWith('/app/panel')) return { section: 'Gestión', title: 'Mi panel', icon: 'space_dashboard' };
    return { section: 'SurtiVentas', title: 'Panel general', icon: 'space_dashboard' };
  });

  constructor(
    protected readonly authService: AuthService,
    private readonly router: Router,
  ) {}

  protected onNotificationsOpened(): void {
    this.notifications.markAllRead();
  }

  protected syncNow(): void {
    void this.outbox.syncNow();
  }

  protected logout(): void {
    this.notifications.disconnect();
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
