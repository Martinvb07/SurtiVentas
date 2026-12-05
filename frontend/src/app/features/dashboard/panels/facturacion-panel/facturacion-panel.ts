import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../../../core/auth/auth.service';
import { DashboardService } from '../../dashboard.service';
import { BillingDashboard } from '../../models/dashboard.model';
import { valueBar } from '../../ui/charts';
import { ChartComponent } from '../../ui/chart/chart';
import { KpiCard } from '../../ui/kpi-card/kpi-card';
import { QuickAction } from '../../ui/quick-action/quick-action';
import { DashSkeleton } from '../../../../shared/ui/skeleton/table-skeleton';
import { DashAlert, DashAlerts } from '../../ui/alerts/dash-alerts';
import { DashHero } from '../../ui/hero/dash-hero';
import { BillingService } from '../../../billing/billing.service';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-facturacion-panel',
  imports: [CurrencyPipe, DashHero, DashAlerts, DashSkeleton, RouterLink, MatButtonModule, MatIconModule, ChartComponent, KpiCard, QuickAction],
  templateUrl: './facturacion-panel.html',
})
export class FacturacionPanel {
  private readonly service = inject(DashboardService);
  protected readonly auth = inject(AuthService);

  protected readonly data = signal<BillingDashboard | null>(null);
  protected readonly loading = signal(true);
  private readonly overdueInvoices = signal(0);

  protected readonly alerts = computed<DashAlert[]>(() => {
    const d = this.data();
    if (!d) return [];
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
    if (d.ordersToBill > 0) {
      list.push({
        icon: 'request_quote',
        tone: 'info',
        title: plural(d.ordersToBill, 'pedido', 'pedidos'),
        text: 'entregados esperando factura',
        route: '/app/billing/billable',
      });
    }
    if (d.customersOverLimit > 0) {
      list.push({
        icon: 'gpp_bad',
        tone: 'warning',
        title: plural(d.customersOverLimit, 'cliente', 'clientes'),
        text: 'sobre su cupo de crédito',
        route: '/app/customers',
      });
    }
    return list;
  });

  protected readonly classificationConfig = computed(() => {
    const d = this.data();
    if (!d) return null;
    const hasData = d.receivablesByClassification.some((s) => s.value > 0);
    return hasData
      ? valueBar(
          d.receivablesByClassification.map((s) => s.label),
          d.receivablesByClassification.map((s) => s.value),
          'Cartera',
        )
      : null;
  });

  constructor() {
    inject(BillingService)
      .search({ page: 0, size: 1, overdue: true })
      .subscribe({ next: (page) => this.overdueInvoices.set(page.totalElements), error: () => {} });

    this.service.billing().subscribe({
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
