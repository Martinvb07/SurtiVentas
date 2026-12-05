import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../../../core/auth/auth.service';
import { DashboardService } from '../../dashboard.service';
import { DriverDashboard } from '../../models/dashboard.model';
import { KpiCard } from '../../ui/kpi-card/kpi-card';
import { QuickAction } from '../../ui/quick-action/quick-action';
import { DashSkeleton } from '../../../../shared/ui/skeleton/table-skeleton';
import { DashAlert, DashAlerts } from '../../ui/alerts/dash-alerts';
import { DashHero } from '../../ui/hero/dash-hero';

@Component({
  selector: 'app-conductor-panel',
  imports: [CurrencyPipe, DashHero, DashAlerts, DashSkeleton, MatIconModule, KpiCard, QuickAction],
  templateUrl: './conductor-panel.html',
})
export class ConductorPanel {
  private readonly service = inject(DashboardService);
  protected readonly auth = inject(AuthService);

  protected readonly data = signal<DriverDashboard | null>(null);
  protected readonly loading = signal(true);

  protected readonly alerts = computed<DashAlert[]>(() => {
    const d = this.data();
    if (!d) return [];
    const list: DashAlert[] = [];
    if (d.assignedToMe > 0) {
      list.push({
        icon: 'local_shipping',
        tone: 'info',
        title: plural(d.assignedToMe, 'entrega', 'entregas'),
        text: 'pendientes en tu ruta',
        route: '/app/logistics/deliveries',
      });
    }
    if (d.incidentsOpen > 0) {
      list.push({
        icon: 'report',
        tone: 'danger',
        title: plural(d.incidentsOpen, 'novedad abierta', 'novedades abiertas'),
        text: 'por resolver',
        route: '/app/logistics/deliveries',
      });
    }
    return list;
  });

  constructor() {
    this.service.driver().subscribe({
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
