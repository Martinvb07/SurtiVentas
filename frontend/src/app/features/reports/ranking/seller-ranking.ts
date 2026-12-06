import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, effect, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RankingRow } from '../models/report.model';
import { ReportsService } from '../reports.service';

/** Sellers ranked by goal attainment (or sales when there are no goals). */
@Component({
  selector: 'sv-seller-ranking',
  imports: [CurrencyPipe, DecimalPipe, MatIconModule],
  template: `
    <section class="rk">
      <header>
        <mat-icon>emoji_events</mat-icon>
        <h2>Ranking de vendedores</h2>
      </header>
      @for (r of rows(); track r.sellerId) {
        <div class="rk-row" [class.me]="r.me" [class.top]="r.position <= 3">
          <span class="rk-pos" [attr.data-pos]="r.position">
            @if (r.position <= 3) {
              <mat-icon>workspace_premium</mat-icon>
            }
            <b>{{ r.position }}</b>
          </span>
          <div class="rk-main">
            <div class="rk-name">
              <strong>{{ r.sellerName }}</strong>
              @if (r.me) { <span class="rk-me">Tú</span> }
              @if (r.goalMet) { <span class="rk-met"><mat-icon>check</mat-icon>Meta</span> }
            </div>
            <div class="rk-bar"><i [style.width.%]="bar(r)" [class.met]="r.goalMet"></i></div>
            <small>{{ r.orders }} pedidos · {{ r.customers }} tiendas</small>
          </div>
          <div class="rk-nums">
            <strong class="numeric">{{ r.sales | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong>
            <small>
              @if (r.attainmentPct != null) {
                {{ r.attainmentPct | number: '1.0-0' }}% de la meta
              } @else {
                Sin meta
              }
            </small>
          </div>
        </div>
      } @empty {
        <p class="rp-empty">No hay vendedores activos.</p>
      }
    </section>
  `,
})
export class SellerRanking {
  private readonly reports = inject(ReportsService);

  readonly month = input<string>();
  protected readonly rows = signal<RankingRow[]>([]);

  constructor() {
    effect(() => {
      this.reports.ranking(this.month()).subscribe((r) => this.rows.set(r));
    });
  }

  protected bar(r: RankingRow): number {
    if (r.attainmentPct != null) return Math.max(2, Math.min(100, r.attainmentPct));
    const max = Math.max(...this.rows().map((x) => x.sales), 1);
    return Math.max(2, (r.sales / max) * 100);
  }
}
