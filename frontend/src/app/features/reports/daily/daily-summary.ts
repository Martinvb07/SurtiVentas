import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { DailySummary, pctChange } from '../models/report.model';
import { ReportsService } from '../reports.service';

function iso(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** The manager's day in one screen; the same summary goes out by email every evening. */
@Component({
  selector: 'app-daily-summary',
  imports: [CurrencyPipe, DecimalPipe, MatButtonModule, MatIconModule, MatTooltipModule, RouterLink],
  template: `
    <div class="wh-page rp-page">
      <header class="wh-head">
        <div>
          <h1>Resumen del día</h1>
          <p class="subtitle">Cómo le fue hoy al negocio. Llega por correo a los administradores cada noche a las 7:40 p. m.</p>
        </div>
        <button mat-stroked-button (click)="send()" [disabled]="sending()">
          <mat-icon>forward_to_inbox</mat-icon> Enviar por correo
        </button>
      </header>

      <div class="rp-daynav">
        <button mat-icon-button (click)="shift(-1)" aria-label="Día anterior"><mat-icon>chevron_left</mat-icon></button>
        <div class="rp-day">
          <strong>{{ dayLabel() }}</strong>
          @if (isToday()) { <span class="rp-today">Hoy</span> }
        </div>
        <button mat-icon-button (click)="shift(1)" [disabled]="isToday()" aria-label="Día siguiente">
          <mat-icon>chevron_right</mat-icon>
        </button>
        @if (!isToday()) {
          <button mat-button (click)="goToday()">Ir a hoy</button>
        }
      </div>

      @if (data(); as d) {
        <div class="wh-kpis rp-kpis">
          <div class="is-hero">
            <mat-icon>payments</mat-icon>
            <span>
              <small>Ventas</small>
              <strong>{{ d.sales | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong>
              @if (salesChange(); as c) {
                <em class="rp-delta" [class.up]="c >= 0" [class.down]="c < 0">
                  <mat-icon>{{ c >= 0 ? 'trending_up' : 'trending_down' }}</mat-icon>
                  {{ c >= 0 ? '+' : '' }}{{ c | number: '1.0-0' }}% vs el {{ weekday() }} pasado
                </em>
              } @else {
                <em>Semana pasada: {{ d.salesPrev | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</em>
              }
            </span>
          </div>
          <div>
            <mat-icon>receipt</mat-icon>
            <span>
              <small>Pedidos</small>
              <strong>{{ d.orders }}</strong>
              <em>Ticket promedio {{ d.avgTicket | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</em>
            </span>
          </div>
          <div [class.is-good]="(d.marginPct ?? 0) > 0">
            <mat-icon>savings</mat-icon>
            <span>
              <small>Margen</small>
              <strong>{{ d.margin | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong>
              <em>{{ d.marginPct != null ? (d.marginPct | number: '1.0-1') + '% de la venta' : 'Sin costos cargados' }}</em>
            </span>
          </div>
          <div>
            <mat-icon>account_balance_wallet</mat-icon>
            <span>
              <small>Recaudado</small>
              <strong>{{ d.collected | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong>
              <em>Facturado {{ d.invoiced | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</em>
            </span>
          </div>
          <div [class.is-warn]="d.incidents > 0">
            <mat-icon>local_shipping</mat-icon>
            <span>
              <small>Entregas</small>
              <strong>{{ d.delivered }}</strong>
              <em>{{ d.incidents > 0 ? d.incidents + ' con novedad' : 'Sin novedades' }}</em>
            </span>
          </div>
          <div>
            <mat-icon>storefront</mat-icon>
            <span>
              <small>Tiendas atendidas</small>
              <strong>{{ d.customersServed }}</strong>
              <em>{{ d.newCustomers > 0 ? d.newCustomers + ' tiendas nuevas' : 'Ninguna tienda nueva' }}</em>
            </span>
          </div>
        </div>

        <div class="rp-grid">
          <section class="rp-card">
            <h2>Vendedores</h2>
            @for (s of d.sellers; track s.key) {
              <div class="rp-bar-row">
                <div class="rp-bar-label">
                  <span>{{ s.label }}</span>
                  <small>{{ s.orders }} {{ s.orders === 1 ? 'pedido' : 'pedidos' }}</small>
                </div>
                <div class="rp-bar"><i [style.width.%]="share(s.revenue, d.sellers[0].revenue)"></i></div>
                <strong class="numeric">{{ s.revenue | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong>
              </div>
            } @empty {
              <p class="rp-empty">No hubo ventas este día.</p>
            }
          </section>

          <section class="rp-card">
            <h2>Lo más vendido</h2>
            @for (p of d.topProducts; track p.key; let i = $index) {
              <div class="rp-rank-row">
                <span class="rp-pos">{{ i + 1 }}</span>
                <div class="rp-bar-label">
                  <span>{{ p.label }}</span>
                  <small>{{ p.units }} und · {{ p.detail }}</small>
                </div>
                <strong class="numeric">{{ p.revenue | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong>
              </div>
            } @empty {
              <p class="rp-empty">Sin productos vendidos.</p>
            }
          </section>

          <section class="rp-card rp-alerts">
            <h2>Para estar pendiente</h2>
            <a routerLink="/app/reports/comparison" class="rp-alert">
              <mat-icon>calendar_month</mat-icon>
              <span><small>Ventas del mes</small><strong>{{ d.monthSales | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong></span>
              <mat-icon class="go">chevron_right</mat-icon>
            </a>
            <a routerLink="/app/billing/aging" class="rp-alert" [class.bad]="d.overdueDebt > 0">
              <mat-icon>schedule</mat-icon>
              <span><small>Cartera vencida</small><strong>{{ d.overdueDebt | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong></span>
              <mat-icon class="go">chevron_right</mat-icon>
            </a>
            <a routerLink="/app/catalog/products" [queryParams]="{ lowStock: true }" class="rp-alert" [class.warn]="d.lowStockProducts > 0">
              <mat-icon>inventory</mat-icon>
              <span><small>Productos con stock bajo</small><strong>{{ d.lowStockProducts }}</strong></span>
              <mat-icon class="go">chevron_right</mat-icon>
            </a>
            <a routerLink="/app/catalog/expiry" class="rp-alert" [class.warn]="d.expiringLots > 0">
              <mat-icon>event_busy</mat-icon>
              <span><small>Lotes vencidos o por vencer (15 días)</small><strong>{{ d.expiringLots }}</strong></span>
              <mat-icon class="go">chevron_right</mat-icon>
            </a>
          </section>
        </div>
      } @else if (loading()) {
        <div class="rp-loading">Cargando…</div>
      }
    </div>
  `,
})
export class DailySummaryPage {
  private readonly reports = inject(ReportsService);
  private readonly snack = inject(MatSnackBar);

  protected readonly date = signal(iso(new Date()));
  protected readonly data = signal<DailySummary | null>(null);
  protected readonly loading = signal(true);
  protected readonly sending = signal(false);

  protected readonly isToday = computed(() => this.date() === iso(new Date()));
  protected readonly salesChange = computed(() => {
    const d = this.data();
    return d ? pctChange(d.sales, d.salesPrev) : null;
  });
  protected readonly dayLabel = computed(() => {
    const s = new Date(this.date() + 'T12:00:00').toLocaleDateString('es-CO', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    return s.charAt(0).toUpperCase() + s.slice(1).replace(',', '');
  });
  protected readonly weekday = computed(() =>
    new Date(this.date() + 'T12:00:00').toLocaleDateString('es-CO', { weekday: 'long' }),
  );

  constructor() {
    this.load();
  }

  protected shift(days: number): void {
    const d = new Date(this.date() + 'T12:00:00');
    d.setDate(d.getDate() + days);
    this.date.set(iso(d));
    this.load();
  }

  protected goToday(): void {
    this.date.set(iso(new Date()));
    this.load();
  }

  protected share(value: number, max: number): number {
    return max > 0 ? Math.max(4, (value / max) * 100) : 0;
  }

  protected send(): void {
    this.sending.set(true);
    this.reports.sendDaily().subscribe({
      next: (r) => {
        this.sending.set(false);
        this.snack.open(
          !r.emailEnabled
            ? 'El correo aún no está configurado en el servidor'
            : r.emailed > 0
              ? `Resumen enviado a ${r.emailed} ${r.emailed === 1 ? 'administrador' : 'administradores'}`
              : 'Ningún administrador tiene correo registrado',
          'OK',
          { duration: 4000 },
        );
      },
      error: () => this.sending.set(false),
    });
  }

  private load(): void {
    this.loading.set(true);
    this.reports.daily(this.date()).subscribe({
      next: (d) => {
        this.data.set(d);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
