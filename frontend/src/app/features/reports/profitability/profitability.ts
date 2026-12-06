import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Observable, of } from 'rxjs';
import { ExportRequest } from '../../../shared/export/export.service';
import { ExportMenu } from '../../../shared/export/export-menu';
import { persistedSignal } from '../../../shared/ui/persisted/persisted-signal';
import { toIsoDate } from '../../catalog/lot-utils';
import { ProfitGroup, ProfitRow, ProfitabilityReport } from '../models/report.model';
import { ReportsService } from '../reports.service';

type Sort = 'margin' | 'revenue' | 'pct';

const GROUPS: { value: ProfitGroup; label: string; noun: string }[] = [
  { value: 'product', label: 'Producto', noun: 'Producto' },
  { value: 'category', label: 'Categoría', noun: 'Categoría' },
  { value: 'customer', label: 'Tienda', noun: 'Tienda' },
  { value: 'seller', label: 'Vendedor', noun: 'Vendedor' },
];

/** Gross margin (sale − average cost) by product, category, store or seller. */
@Component({
  selector: 'app-profitability',
  imports: [
    CurrencyPipe,
    DecimalPipe,
    FormsModule,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatTooltipModule,
    ExportMenu,
  ],
  template: `
    <div class="wh-page rp-page">
      <header class="wh-head">
        <div>
          <h1>Rentabilidad</h1>
          <p class="subtitle">Cuánto deja cada venta: precio de venta menos el costo promedio de compra.</p>
        </div>
        <sv-export-menu [source]="exportSource" />
      </header>

      <div class="rp-filters">
        <div class="wh-seg">
          @for (g of groups; track g.value) {
            <button [class.is-active]="groupBy() === g.value" (click)="setGroup(g.value)">{{ g.label }}</button>
          }
        </div>
        <div class="rp-quick">
          @for (q of quick; track q.label) {
            <button mat-button (click)="quickRange(q.days)">{{ q.label }}</button>
          }
        </div>
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="rp-range">
          <mat-label>Periodo</mat-label>
          <mat-date-range-input [rangePicker]="picker">
            <input matStartDate [(ngModel)]="from" placeholder="Desde" />
            <input matEndDate [(ngModel)]="to" placeholder="Hasta" (dateChange)="load()" />
          </mat-date-range-input>
          <mat-datepicker-toggle matIconSuffix [for]="picker" />
          <mat-date-range-picker #picker />
        </mat-form-field>
      </div>

      @if (data(); as d) {
        <div class="wh-kpis">
          <div>
            <mat-icon>payments</mat-icon>
            <span><small>Ventas</small><strong>{{ d.totals.revenue | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong>
              <em>{{ d.totals.orders }} pedidos · {{ d.totals.units | number }} und</em></span>
          </div>
          <div>
            <mat-icon>shopping_bag</mat-icon>
            <span><small>Costo de lo vendido</small><strong>{{ d.totals.cost | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong>
              <em>Costo promedio de compra</em></span>
          </div>
          <div class="is-good">
            <mat-icon>savings</mat-icon>
            <span><small>Margen bruto</small><strong>{{ d.totals.margin | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong>
              <em>{{ d.totals.marginPct != null ? (d.totals.marginPct | number: '1.0-1') + '% de la venta' : '—' }}</em></span>
          </div>
        </div>

        @if (d.productsWithoutCost.length) {
          <div class="rp-note">
            <mat-icon>info</mat-icon>
            <span>
              {{ d.productsWithoutCost.length }} {{ d.productsWithoutCost.length === 1 ? 'producto no tiene' : 'productos no tienen' }}
              costo ({{ d.productsWithoutCost.slice(0, 3).join(', ') }}{{ d.productsWithoutCost.length > 3 ? '…' : '' }}):
              sus ventas ({{ d.totals.revenueWithoutCost | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}) no entran en el margen.
              Cárgalo en el producto o con una orden de compra.
            </span>
          </div>
        }

        <section class="rp-card rp-table-card">
          <div class="rp-table-head">
            <span>{{ noun() }}</span>
            <button class="rp-sort" [class.on]="sort() === 'revenue'" (click)="sort.set('revenue')">Ventas</button>
            <span class="hide-sm">Costo</span>
            <button class="rp-sort" [class.on]="sort() === 'margin'" (click)="sort.set('margin')">Margen</button>
            <button class="rp-sort" [class.on]="sort() === 'pct'" (click)="sort.set('pct')">%</button>
          </div>
          @for (r of rows(); track r.key) {
            <div class="rp-table-row">
              <div class="rp-bar-label">
                <span>{{ r.label }}</span>
                <small>{{ r.detail ? r.detail + ' · ' : '' }}{{ r.units | number }} und · {{ r.orders }} pedidos</small>
              </div>
              <span class="numeric">{{ r.revenue | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</span>
              <span class="numeric hide-sm muted">{{ r.cost | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</span>
              <strong class="numeric" [class.neg]="r.margin < 0">{{ r.margin | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong>
              <span class="rp-pct" [class]="tone(r)">
                @if (r.marginPct != null) {
                  <i [style.width.%]="clamp(r.marginPct)"></i>
                  <b>{{ r.marginPct | number: '1.0-1' }}%</b>
                } @else {
                  <b matTooltip="Sin costo cargado">—</b>
                }
              </span>
            </div>
          } @empty {
            <p class="rp-empty">No hubo ventas en el periodo.</p>
          }
        </section>
      } @else if (loading()) {
        <div class="rp-loading">Cargando…</div>
      }
    </div>
  `,
})
export class ProfitabilityPage {
  private readonly reports = inject(ReportsService);

  protected readonly groups = GROUPS;
  protected readonly quick = [
    { label: 'Este mes', days: 0 },
    { label: '30 días', days: 30 },
    { label: '90 días', days: 90 },
  ];
  protected readonly groupBy = persistedSignal<ProfitGroup>('report_profit_group', 'product');
  protected readonly sort = signal<Sort>('margin');
  protected readonly data = signal<ProfitabilityReport | null>(null);
  protected readonly loading = signal(true);
  protected from: Date | null = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  protected to: Date | null = new Date();

  protected readonly noun = computed(() => GROUPS.find((g) => g.value === this.groupBy())?.noun ?? '');

  protected readonly rows = computed(() => {
    const rows = [...(this.data()?.rows ?? [])];
    const s = this.sort();
    const key = (r: ProfitRow) => (s === 'revenue' ? r.revenue : s === 'pct' ? (r.marginPct ?? -999) : r.margin);
    return rows.sort((a, b) => key(b) - key(a));
  });

  protected readonly exportSource = (): Observable<ExportRequest> => {
    const d = this.data();
    return of({
      title: `Rentabilidad por ${this.noun().toLowerCase()}`,
      subtitle: d ? `Del ${d.from} al ${d.to}` : null,
      columns: [
        { label: this.noun() },
        { label: 'Unidades', type: 'number' },
        { label: 'Pedidos', type: 'number' },
        { label: 'Ventas', type: 'money' },
        { label: 'Costo', type: 'money' },
        { label: 'Margen', type: 'money' },
        { label: 'Margen %', type: 'number' },
      ],
      rows: this.rows().map((r) => [r.label, r.units, r.orders, r.revenue, r.cost, r.margin, r.marginPct ?? null]),
      totals: d
        ? ['Total', d.totals.units, d.totals.orders, d.totals.revenue, d.totals.cost, d.totals.margin, d.totals.marginPct ?? null]
        : null,
    });
  };

  constructor() {
    this.load();
  }

  protected setGroup(g: ProfitGroup): void {
    this.groupBy.set(g);
    this.load();
  }

  protected quickRange(days: number): void {
    const now = new Date();
    this.to = now;
    this.from = days === 0 ? new Date(now.getFullYear(), now.getMonth(), 1) : new Date(now.getTime() - days * 86_400_000);
    this.load();
  }

  protected tone(r: ProfitRow): string {
    const p = r.marginPct;
    if (p == null) return 'none';
    return p < 10 ? 'low' : p < 20 ? 'mid' : 'high';
  }

  protected clamp(p: number): number {
    return Math.max(2, Math.min(100, p * 2));
  }

  protected load(): void {
    if (!this.from || !this.to) return;
    this.loading.set(true);
    this.reports.profitability(toIsoDate(this.from), toIsoDate(this.to), this.groupBy()).subscribe({
      next: (d) => {
        this.data.set(d);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
