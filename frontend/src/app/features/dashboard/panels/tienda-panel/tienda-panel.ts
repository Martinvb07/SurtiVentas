import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { Order } from '../../../orders/models/order.model';
import { PortalSummary } from '../../../portal/models/portal.model';
import { PortalService } from '../../../portal/portal.service';
import { orderStatusLabel, orderStatusTone } from '../../status-ui';
import { KpiCard } from '../../ui/kpi-card/kpi-card';
import { QuickAction } from '../../ui/quick-action/quick-action';
import { StatusChip } from '../../../../shared/ui/status-chip/status-chip';
import { DashSkeleton } from '../../../../shared/ui/skeleton/table-skeleton';
import { DashAlert, DashAlerts } from '../../ui/alerts/dash-alerts';
import { DashHero } from '../../ui/hero/dash-hero';

/**
 * Self-service portal home for the store owner (COMPRADOR): account statement,
 * its catalog ("Hacer pedido"), recent orders and a one-click "repeat last order".
 */
@Component({
  selector: 'app-tienda-panel',
  imports: [RouterLink, DashHero, DashAlerts, DashSkeleton, CurrencyPipe, DatePipe, MatButtonModule, MatIconModule, KpiCard, QuickAction, StatusChip],
  templateUrl: './tienda-panel.html',
})
export class TiendaPanel {
  private readonly portalService = inject(PortalService);
  private readonly snackBar = inject(MatSnackBar);
  protected readonly auth = inject(AuthService);
  protected readonly statusLabel = orderStatusLabel;
  protected readonly statusTone = orderStatusTone;

  protected readonly summary = signal<PortalSummary | null>(null);
  protected readonly recentOrders = signal<Order[]>([]);
  protected readonly loading = signal(true);
  protected readonly repeating = signal(false);

  protected readonly alerts = computed<DashAlert[]>(() => {
    const s = this.summary();
    if (!s) return [];
    const list: DashAlert[] = [];
    if (s.ordersToConfirm > 0) {
      list.push({
        icon: 'hourglass_top',
        tone: 'warning',
        title: `${s.ordersToConfirm} ${s.ordersToConfirm === 1 ? 'pedido' : 'pedidos'}`,
        text: s.sellerName ? `esperando que ${s.sellerName} confirme` : 'por confirmar',
        route: '/app/portal/orders',
      });
    }
    if (s.overdueInvoices <= 0) return list;
    return [
      ...list,
      {
        icon: 'event_busy',
        tone: 'danger',
        title: `${s.overdueInvoices} ${s.overdueInvoices === 1 ? 'factura vencida' : 'facturas vencidas'}`,
        text: 'por pagar',
        route: '/app/portal/invoices',
      },
    ];
  });

  constructor() {
    this.load();
  }

  protected repeatLast(): void {
    if (!confirm('¿Enviar otra vez tu último pedido, con los mismos productos y cantidades?')) return;
    this.repeating.set(true);
    this.portalService.repeatLastOrder().subscribe({
      next: (order) => {
        this.repeating.set(false);
        this.snackBar.open(
          order.status === 'POR_CONFIRMAR'
            ? `Pedido ${order.orderNumber} enviado a ${order.sellerName} para confirmar`
            : `Pedido ${order.orderNumber} creado`,
          'Cerrar',
          { duration: 4000 },
        );
        this.load();
      },
      error: (error) => {
        this.repeating.set(false);
        this.snackBar.open(error.error?.message ?? 'No se pudo repetir el pedido.', 'Cerrar', {
          duration: 4000,
        });
      },
    });
  }

  private load(): void {
    this.loading.set(true);
    this.portalService.summary().subscribe({
      next: (summary) => {
        this.summary.set(summary);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
    this.portalService.orders(0, 6).subscribe((page) => this.recentOrders.set(page.content));
  }
}
