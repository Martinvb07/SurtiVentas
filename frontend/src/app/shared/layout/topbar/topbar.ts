import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatBadgeModule } from '@angular/material/badge';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { ConnectivityService } from '../../../core/offline/connectivity.service';
import { OrderOutboxService } from '../../../core/offline/order-outbox.service';
import { AppNotification } from '../../../core/realtime/notification.model';
import { NotificationService, notificationLook } from '../../../core/realtime/notification.service';
import { LayoutService } from '../../../core/ui/layout.service';
import { ThemeService } from '../../../core/ui/theme.service';
import { roleLabel } from '../../../features/users/role-ui';
import { clearPersistedFilters } from '../../ui/persisted/persisted-signal';
import { ShortcutsService } from '../../ui/shortcuts/shortcuts.service';
import { NAV_SECTIONS, NavLeaf, isNavGroup } from '../sidebar/nav-config';

/** Every navigable page with the sidebar section it belongs to. */
const PAGES: { section: string; leaf: NavLeaf }[] = NAV_SECTIONS.flatMap((section) =>
  section.entries.flatMap((entry) =>
    (isNavGroup(entry) ? entry.items : [entry]).map((leaf) => ({ section: section.label, leaf })),
  ),
);

@Component({
  selector: 'app-topbar',
  imports: [CurrencyPipe, DatePipe, MatIconModule, MatBadgeModule, MatButtonModule, MatMenuModule, MatTooltipModule, RouterLink],
  templateUrl: './topbar.html',
  styleUrl: './topbar.scss',
})
export class Topbar {
  protected readonly notifications = inject(NotificationService);
  protected readonly connectivity = inject(ConnectivityService);
  protected readonly outbox = inject(OrderOutboxService);
  protected readonly layout = inject(LayoutService);
  protected readonly theme = inject(ThemeService);
  protected readonly shortcuts = inject(ShortcutsService);
  protected readonly look = notificationLook;
  protected readonly roleLabel = roleLabel;

  /** Restarts the bell's shake animation on every new notification. */
  protected readonly ringing = computed(() => this.notifications.ring());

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
    if (path.startsWith('/app/account')) return { section: 'Mi cuenta', title: 'Seguridad', icon: 'shield_person' };
    return { section: 'SurtiVentas', title: 'Panel general', icon: 'space_dashboard' };
  });

  constructor(
    protected readonly authService: AuthService,
    private readonly router: Router,
  ) {}

  protected onNotificationsOpened(): void {
    this.notifications.requestSystemPermission();
  }

  protected openNotification(n: AppNotification): void {
    this.notifications.markAllRead();
    this.notifications.open(n);
  }

  /** "hace 5 min", "hace 2 h", "ayer"… */
  protected ago(timestamp: string): string {
    const diff = (Date.now() - new Date(timestamp).getTime()) / 1000;
    if (diff < 60) return 'ahora';
    if (diff < 3600) return `hace ${Math.floor(diff / 60)} min`;
    if (diff < 86400) return `hace ${Math.floor(diff / 3600)} h`;
    if (diff < 172800) return 'ayer';
    return `hace ${Math.floor(diff / 86400)} días`;
  }

  protected syncNow(): void {
    void this.outbox.syncNow();
  }

  protected logout(): void {
    this.notifications.disconnect();
    clearPersistedFilters();
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
