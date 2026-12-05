import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../../../core/auth/auth.service';
import { DashboardService } from '../../dashboard.service';
import { SellerDashboard } from '../../models/dashboard.model';
import { orderStatusLabel, orderStatusTone } from '../../status-ui';
import { statusDoughnut, trendLine } from '../../ui/charts';
import { ChartComponent } from '../../ui/chart/chart';
import { KpiCard } from '../../ui/kpi-card/kpi-card';
import { QuickAction } from '../../ui/quick-action/quick-action';
import { StatusChip } from '../../../../shared/ui/status-chip/status-chip';
import { DashSkeleton } from '../../../../shared/ui/skeleton/table-skeleton';
import { DashAlert, DashAlerts } from '../../ui/alerts/dash-alerts';
import { DashHero } from '../../ui/hero/dash-hero';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-vendedor-panel',
  imports: [CurrencyPipe, DashHero, DashAlerts, DashSkeleton, RouterLink, MatButtonModule, MatIconModule, ChartComponent, KpiCard, QuickAction, StatusChip],
  templateUrl: './vendedor-panel.html',
})
export class VendedorPanel {
  private readonly service = inject(DashboardService);
  protected readonly auth = inject(AuthService);
  protected readonly statusLabel = orderStatusLabel;
  protected readonly statusTone = orderStatusTone;

  protected readonly data = signal<SellerDashboard | null>(null);
  protected readonly loading = signal(true);

  protected readonly alerts = computed<DashAlert[]>(() => {
    const d = this.data();
    if (!d) return [];
    const count = (key: string) => d.myOrdersByStatus.find((s) => s.key === key)?.count ?? 0;
    const list: DashAlert[] = [];
    const toConfirm = count('POR_CONFIRMAR');
    if (toConfirm > 0) {
      list.push({
        icon: 'storefront',
        tone: 'warning',
        title: plural(toConfirm, 'pedido de tus tiendas', 'pedidos de tus tiendas'),
        text: 'por revisar y confirmar',
        route: '/app/orders',
        filters: { 'orders.status': 'POR_CONFIRMAR' },
      });
    }
    const novelties = count('NOVEDAD');
    if (novelties > 0) {
      list.push({
        icon: 'report',
        tone: 'danger',
        title: plural(novelties, 'pedido tuyo', 'pedidos tuyos'),
        text: 'con novedad en la entrega',
        route: '/app/orders',
        filters: { 'orders.status': 'NOVEDAD' },
      });
    }
    return list;
  });

  protected readonly trendConfig = computed(() => {
    const d = this.data();
    return d ? trendLine(d.mySalesTrend, 'Mis ventas') : null;
  });

  protected readonly statusConfig = computed(() => {
    const d = this.data();
    return d && d.myOrdersByStatus.length ? statusDoughnut(d.myOrdersByStatus) : null;
  });

  constructor() {
    this.service.seller().subscribe({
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
