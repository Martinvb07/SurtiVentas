import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Client, IMessage } from '@stomp/stompjs';
import { AuthService } from '../auth/auth.service';
import { Role } from '../auth/models/role.enum';
import { TokenStorageService } from '../auth/token-storage.service';
import { SvSnackBar } from '../ui/toast';
import { AppNotification } from './notification.model';

const MAX_ITEMS = 30;

/** Icon + colour for each notification type sent by the backend. */
export function notificationLook(type: string): { icon: string; tone: 'info' | 'success' | 'warning' | 'danger' } {
  switch (type) {
    case 'STOCK_AGOTADO':
      return { icon: 'remove_shopping_cart', tone: 'danger' };
    case 'STOCK_BAJO':
      return { icon: 'trending_down', tone: 'warning' };
    case 'NOVEDAD':
      return { icon: 'report', tone: 'danger' };
    case 'ENTREGADO':
      return { icon: 'task_alt', tone: 'success' };
    case 'POR_CONFIRMAR':
      return { icon: 'storefront', tone: 'warning' };
    case 'CIERRE_CAJA':
      return { icon: 'price_check', tone: 'success' };
    case 'ASIGNADO_RUTA':
      return { icon: 'local_shipping', tone: 'info' };
    case 'FACTURADO':
      return { icon: 'inventory', tone: 'info' };
    case 'BACKUP':
      return { icon: 'backup', tone: 'danger' };
    case 'RESUMEN_DIA':
      return { icon: 'insights', tone: 'info' };
    default:
      return { icon: 'shopping_cart', tone: 'info' };
  }
}

/** Screen where the person who receives a notification acts on it. */
function targetRoute(n: AppNotification, role: Role | undefined): string {
  if (n.type.startsWith('STOCK_')) return '/app/catalog/products';
  if (n.type === 'POR_CONFIRMAR') return '/app/orders';
  if (n.type === 'CIERRE_CAJA') return '/app/logistics/cash-closes';
  if (n.type === 'BACKUP') return '/app/system/backups';
  if (n.type === 'RESUMEN_DIA') return '/app/reports/daily';
  switch (role) {
    case Role.BODEGUERO:
      return '/app/logistics/warehouse';
    case Role.CONDUCTOR:
      return '/app/logistics/deliveries';
    case Role.FACTURADOR:
      return n.type === 'ENTREGADO' ? '/app/billing/billable' : '/app/billing/invoices';
    default:
      return '/app/orders';
  }
}

/**
 * Real-time notifications over STOMP/WebSocket. On connect it subscribes to the
 * current user's role topic; each event feeds the topbar bell, shows a toast
 * and — when the window is in the background (e.g. the desktop app minimised)
 * — a system notification. The list survives reloads (per user, this device).
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly auth = inject(AuthService);
  private readonly tokenStorage = inject(TokenStorageService);
  private readonly router = inject(Router);
  private readonly snackBar = inject(SvSnackBar);

  private client?: Client;

  private readonly items = signal<AppNotification[]>([]);
  readonly notifications = this.items.asReadonly();
  readonly unreadCount = computed(() => this.items().filter((n) => !n.read).length);
  /** Bumped on every new notification so the bell can ring. */
  readonly ring = signal(0);

  private get storageKey(): string {
    return `sv_notifications:${this.auth.currentUser()?.id ?? 'anon'}`;
  }

  connect(): void {
    const user = this.auth.currentUser();
    const token = this.tokenStorage.getAccessToken();
    if (!user || !token || this.client?.active) {
      return;
    }
    this.restore();

    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const brokerURL = `${protocol}://${window.location.host}/ws`;

    this.client = new Client({
      brokerURL,
      connectHeaders: { Authorization: `Bearer ${token}` },
      reconnectDelay: 5000,
      onConnect: () => {
        const onMessage = (message: IMessage) => this.push(JSON.parse(message.body) as AppNotification);
        this.client?.subscribe(`/topic/notifications.${user.role}`, onMessage);
        // Personal channel (e.g. a store's catalog order for its own salesperson).
        this.client?.subscribe(`/topic/notifications.user.${user.id}`, onMessage);
      },
    });
    this.client.activate();
  }

  disconnect(): void {
    void this.client?.deactivate();
    this.client = undefined;
    this.items.set([]);
  }

  markAllRead(): void {
    this.items.update((list) => list.map((n) => ({ ...n, read: true })));
    this.persist();
  }

  clear(): void {
    this.items.set([]);
    this.persist();
  }

  /** Go to the screen where this notification is handled. */
  open(n: AppNotification): void {
    if (n.type === 'POR_CONFIRMAR') {
      // Land on the list already filtered to the orders waiting for confirmation.
      try {
        localStorage.setItem('sv_filter:orders.status', JSON.stringify('POR_CONFIRMAR'));
      } catch {
        /* ignore */
      }
    }
    void this.router.navigateByUrl(targetRoute(n, this.auth.currentUser()?.role));
  }

  /** Ask once for permission to show Windows/system notifications. */
  requestSystemPermission(): void {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      void Notification.requestPermission();
    }
  }

  private push(notification: AppNotification): void {
    const n = { ...notification, read: false };
    this.items.update((list) => [n, ...list].slice(0, MAX_ITEMS));
    this.persist();
    this.ring.update((v) => v + 1);

    const look = notificationLook(n.type);
    this.snackBar
      .show(`${n.title}: ${n.message}`, {
        tone: look.tone === 'danger' ? 'error' : look.tone === 'success' ? 'success' : look.tone === 'warning' ? 'warning' : 'info',
        action: 'Ver',
        duration: 6000,
      })
      .onAction()
      .subscribe(() => this.open(n));

    if (document.hidden && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      const sys = new Notification(n.title, { body: n.message, icon: 'icons/icon-192.png', tag: n.orderNumber ?? n.type });
      sys.onclick = () => {
        window.focus();
        this.open(n);
        sys.close();
      };
    }
  }

  private restore(): void {
    try {
      const raw = localStorage.getItem(this.storageKey);
      this.items.set(raw ? (JSON.parse(raw) as AppNotification[]).slice(0, MAX_ITEMS) : []);
    } catch {
      this.items.set([]);
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.items()));
    } catch {
      /* ignore */
    }
  }
}
