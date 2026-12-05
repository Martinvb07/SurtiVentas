import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { DashSkeleton } from '../../../../shared/ui/skeleton/table-skeleton';
import { BillingService } from '../../../billing/billing.service';
import { DashAlert, DashAlerts } from '../../ui/alerts/dash-alerts';
import { DashHero } from '../../ui/hero/dash-hero';
import { DashboardService } from '../../dashboard.service';
import { AdminDashboard } from '../../models/dashboard.model';
import { statusDoughnut, trendLine, valueBar } from '../../ui/charts';
import { ChartComponent } from '../../ui/chart/chart';
import { KpiCard } from '../../ui/kpi-card/kpi-card';
import { QuickAction } from '../../ui/quick-action/quick-action';

@Component({
  selector: 'app-gerente-panel',
  imports: [MatIconModule, MatButtonModule, RouterLink, ChartComponent, KpiCard, QuickAction, DashHero, DashAlerts, DashSkeleton],
  templateUrl: './gerente-panel.html',
})
export class GerentePanel {
  private readonly service = inject(DashboardService);
  protected readonly auth = inject(AuthService);

  protected readonly data = signal<AdminDashboard | null>(null);
  protected readonly loading = signal(true);
  private readonly overdueInvoices = signal(0);

  protected readonly alerts = computed<DashAlert[]>(() => {
    const d = this.data();
    if (!d) return [];
    const count = (key: string) => d.ordersByStatus.find((s) => s.key === key)?.count ?? 0;
    const list: DashAlert[] = [];
    const overdue = this.overdueInvoices();
    if (overdue > 0) {
      list.push({
        icon: 'event_busy',
        tone: 'danger',
        title: plural(overdue, 'factura vencida', 'facturas vencidas'),
        text: 'por cobrar',
        route: '/app/billing/invoices',
        filters: { 'invoices.overdue': true, 'invoices.status': null },
      });
    }
    if (d.lowStockCount > 0) {
      list.push({
        icon: 'inventory_2',
        tone: 'warning',
        title: plural(d.lowStockCount, 'producto', 'productos'),
        text: 'con stock bajo',
        route: '/app/catalog/products',
        filters: { 'products.lowStock': true },
      });
    }
    const novelties = count('NOVEDAD');
    if (novelties > 0) {
      list.push({
        icon: 'report',
        tone: 'danger',
        title: plural(novelties, 'pedido', 'pedidos'),
        text: 'con novedad en la entrega',
        route: '/app/orders',
        filters: { 'orders.status': 'NOVEDAD' },
      });
    }
    const toApprove = count('PENDIENTE_APROBACION');
    if (toApprove > 0) {
      list.push({
        icon: 'hourglass_top',
        tone: 'info',
        title: plural(toApprove, 'pedido', 'pedidos'),
        text: 'esperando aprobación',
        route: '/app/orders',
        filters: { 'orders.status': 'PENDIENTE_APROBACION' },
      });
    }
    return list;
  });

  protected readonly trendConfig = computed(() => {
    const d = this.data();
    return d ? trendLine(d.salesTrend, 'Ventas') : null;
  });

  protected readonly statusConfig = computed(() => {
    const d = this.data();
    return d && d.ordersByStatus.length ? statusDoughnut(d.ordersByStatus) : null;
  });

  protected readonly sellerConfig = computed(() => {
    const d = this.data();
    return d && d.salesBySeller.length
      ? valueBar(
          d.salesBySeller.map((s) => s.label),
          d.salesBySeller.map((s) => s.value),
          'Ventas',
        )
      : null;
  });

  constructor() {
    inject(BillingService)
      .search({ page: 0, size: 1, overdue: true })
      .subscribe({ next: (page) => this.overdueInvoices.set(page.totalElements), error: () => {} });

    this.service.admin().subscribe({
      next: (d) => {
        this.data.set(d);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
