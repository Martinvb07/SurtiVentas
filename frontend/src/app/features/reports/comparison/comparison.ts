import { CurrencyPipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ChartConfiguration } from 'chart.js';
import { ChartComponent } from '../../dashboard/ui/chart/chart';
import { compactCurrency } from '../../dashboard/ui/charts';
import { persistedSignal } from '../../../shared/ui/persisted/persisted-signal';
import { ComparePeriod, ComparisonReport, DeltaRow, PeriodStats, pctChange } from '../models/report.model';
import { ReportsService } from '../reports.service';

interface Metric {
  label: string;
  key: keyof Pick<PeriodStats, 'sales' | 'orders' | 'avgTicket' | 'customers' | 'units' | 'margin'>;
  money: boolean;
}

const METRICS: Metric[] = [
  { label: 'Ventas', key: 'sales', money: true },
  { label: 'Pedidos', key: 'orders', money: false },
  { label: 'Ticket promedio', key: 'avgTicket', money: true },
  { label: 'Tiendas que compraron', key: 'customers', money: false },
  { label: 'Unidades', key: 'units', money: false },
  { label: 'Margen', key: 'margin', money: true },
];

/** This period so far against the previous one and the same period last year, same number of days. */
@Component({
  selector: 'app-comparison',
  imports: [CurrencyPipe, DecimalPipe, NgTemplateOutlet, MatIconModule, ChartComponent],
  template: `
    <div class="wh-page rp-page">
      <header class="wh-head">
        <div>
          <h1>Comparativos</h1>
          <p class="subtitle">Lo que va del periodo contra el mismo tramo del anterior y del año pasado.</p>
        </div>
        <div class="wh-seg" role="tablist">
          @for (p of periods; track p.value) {
            <button [class.is-active]="period() === p.value" (click)="setPeriod(p.value)">{{ p.label }}</button>
          }
        </div>
      </header>

      @if (data(); as d) {
        <section class="rp-card rp-compare">
          <table>
            <thead>
              <tr>
                <th></th>
                <th class="cur">
                  {{ d.current.label }}
                  <small>{{ range(d.current) }}</small>
                </th>
                <th>
                  {{ d.previous.label }}
                  <small>{{ range(d.previous) }}</small>
                </th>
                <th>
                  {{ d.lastYear.label }}
                  <small>{{ range(d.lastYear) }}</small>
                </th>
              </tr>
            </thead>
            <tbody>
              @for (m of metrics; track m.key) {
                <tr>
                  <td class="k">{{ m.label }}</td>
                  <td class="cur numeric">
                    <strong>{{ fmt(d.current[m.key], m.money) }}</strong>
                  </td>
                  <td class="numeric">
                    {{ fmt(d.previous[m.key], m.money) }}
                    @if (change(d.current[m.key], d.previous[m.key]); as c) {
                      <span class="rp-chip" [class.up]="c >= 0" [class.down]="c < 0">{{ c >= 0 ? '+' : '' }}{{ c | number: '1.0-0' }}%</span>
                    }
                  </td>
                  <td class="numeric">
                    {{ fmt(d.lastYear[m.key], m.money) }}
                    @if (change(d.current[m.key], d.lastYear[m.key]); as c) {
                      <span class="rp-chip" [class.up]="c >= 0" [class.down]="c < 0">{{ c >= 0 ? '+' : '' }}{{ c | number: '1.0-0' }}%</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </section>

        @if (chart(); as cfg) {
          <section class="rp-card">
            <h2>Ventas acumuladas día a día</h2>
            <div class="rp-chart"><app-chart [config]="cfg" /></div>
          </section>
        }

        <div class="rp-grid two">
          <section class="rp-card">
            <h2>Por vendedor</h2>
            <ng-container [ngTemplateOutlet]="deltaList" [ngTemplateOutletContext]="{ rows: d.bySeller, prev: d.previous.label }" />
          </section>
          <section class="rp-card">
            <h2>Por categoría</h2>
            <ng-container [ngTemplateOutlet]="deltaList" [ngTemplateOutletContext]="{ rows: d.byCategory, prev: d.previous.label }" />
          </section>
          <section class="rp-card">
            <h2><mat-icon class="up">trending_up</mat-icon> Productos que más crecieron</h2>
            <ng-container [ngTemplateOutlet]="deltaList" [ngTemplateOutletContext]="{ rows: d.risers, prev: d.previous.label, diff: true }" />
          </section>
          <section class="rp-card">
            <h2><mat-icon class="down">trending_down</mat-icon> Productos que más cayeron</h2>
            <ng-container [ngTemplateOutlet]="deltaList" [ngTemplateOutletContext]="{ rows: d.fallers, prev: d.previous.label, diff: true }" />
          </section>
        </div>
      } @else if (loading()) {
        <div class="rp-loading">Cargando…</div>
      }
    </div>

    <ng-template #deltaList let-rows="rows" let-prev="prev" let-diff="diff">
      @for (r of asRows(rows); track r.label) {
        <div class="rp-delta-row">
          <div class="rp-bar-label">
            <span>{{ r.label }}</span>
            <small>{{ prev }}: {{ r.previous | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</small>
          </div>
          <strong class="numeric">{{ r.current | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong>
          @if (diff) {
            <span class="rp-chip" [class.up]="r.current >= r.previous" [class.down]="r.current < r.previous">
              {{ r.current >= r.previous ? '+' : '−' }}{{ abs(r.current - r.previous) | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}
            </span>
          } @else if (r.changePct != null) {
            <span class="rp-chip" [class.up]="r.changePct >= 0" [class.down]="r.changePct < 0">
              {{ r.changePct >= 0 ? '+' : '' }}{{ r.changePct | number: '1.0-0' }}%
            </span>
          } @else {
            <span class="rp-chip new">Nuevo</span>
          }
        </div>
      } @empty {
        <p class="rp-empty">Sin datos para comparar.</p>
      }
    </ng-template>
  `,
})
export class ComparisonPage {
  private readonly reports = inject(ReportsService);

  protected readonly periods: { value: ComparePeriod; label: string }[] = [
    { value: 'day', label: 'Día' },
    { value: 'week', label: 'Semana' },
    { value: 'month', label: 'Mes' },
  ];
  protected readonly metrics = METRICS;
  protected readonly period = persistedSignal<ComparePeriod>('report_compare_period', 'month');
  protected readonly data = signal<ComparisonReport | null>(null);
  protected readonly loading = signal(true);

  protected readonly chart = computed<ChartConfiguration<'line'> | null>(() => {
    const d = this.data();
    if (!d || d.series.length < 2) return null;
    return {
      type: 'line',
      data: {
        labels: d.series.map((p) => (d.period === 'week' ? ['L', 'M', 'X', 'J', 'V', 'S', 'D'][p.day - 1] : String(p.day))),
        datasets: [
          {
            label: d.current.label,
            data: d.series.map((p) => p.current ?? null),
            borderColor: '#e89b2e',
            backgroundColor: 'rgba(232, 155, 46, 0.14)',
            fill: true,
            tension: 0.3,
            pointRadius: 2,
            spanGaps: false,
          },
          {
            label: d.previous.label,
            data: d.series.map((p) => p.previous ?? null),
            borderColor: '#1b4a7a',
            borderDash: [5, 4],
            fill: false,
            tension: 0.3,
            pointRadius: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'top', labels: { color: '#5b6b7b', boxWidth: 12, font: { size: 11 } } },
          tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${compactCurrency(Number(c.parsed.y))}` } },
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#5b6b7b', font: { size: 10 } } },
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(120, 140, 160, 0.14)' },
            ticks: { color: '#5b6b7b', callback: (v) => compactCurrency(Number(v)), font: { size: 10 } },
          },
        },
      },
    };
  });

  constructor() {
    this.load();
  }

  protected setPeriod(p: ComparePeriod): void {
    this.period.set(p);
    this.load();
  }

  protected change(now: number, before: number): number | null {
    return pctChange(now, before);
  }

  protected fmt(v: number, money: boolean): string {
    return money
      ? '$ ' + Math.round(v).toLocaleString('es-CO')
      : Math.round(v).toLocaleString('es-CO');
  }

  protected range(s: PeriodStats): string {
    const f = new Date(s.from + 'T12:00:00');
    const t = new Date(s.to + 'T12:00:00');
    const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };
    if (s.from === s.to) return f.toLocaleDateString('es-CO', { ...opts, year: 'numeric' });
    return `${f.toLocaleDateString('es-CO', opts)} – ${t.toLocaleDateString('es-CO', { ...opts, year: 'numeric' })}`;
  }

  protected asRows(rows: DeltaRow[]): DeltaRow[] {
    return rows;
  }

  protected abs(v: number): number {
    return Math.abs(v);
  }

  private load(): void {
    this.loading.set(true);
    this.reports.comparison(this.period()).subscribe({
      next: (d) => {
        this.data.set(d);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
