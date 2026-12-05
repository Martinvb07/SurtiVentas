import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Placeholder that mimics a table while its data loads: a header strip and
 * shimmering rows with cells of varied widths.
 *
 *   @if (loading() && !rows().length) { <sv-table-skeleton [cols]="5" /> }
 */
@Component({
  selector: 'sv-table-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'sv-table-skeleton', 'aria-busy': 'true', 'aria-label': 'Cargando…' },
  template: `
    @for (r of rowList(); track r) {
      <div class="sv-sk-row" [style.animation-delay.ms]="r * 40">
        @for (c of colList(); track c) {
          <span class="sv-skeleton" [style.width.%]="width(r, c)"></span>
        }
      </div>
    }
  `,
})
export class TableSkeleton {
  readonly rows = input(6);
  readonly cols = input(5);

  protected readonly rowList = computed(() => Array.from({ length: this.rows() }, (_, i) => i));
  protected readonly colList = computed(() => Array.from({ length: this.cols() }, (_, i) => i));

  /** Deterministic pseudo-random widths so rows don't look identical. */
  protected width(r: number, c: number): number {
    return 45 + (((r + 3) * (c + 7) * 37) % 50);
  }
}

/** Skeleton for a row of KPI tiles plus chart cards on the dashboards. */
@Component({
  selector: 'sv-dash-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'sv-dash-skeleton', 'aria-busy': 'true', 'aria-label': 'Cargando indicadores…' },
  template: `
    <div class="dash-kpis">
      @for (i of [0, 1, 2, 3, 4, 5]; track i) {
        <div class="sv-sk-kpi">
          <span class="sv-skeleton sv-sk-kpi__icon"></span>
          <div class="sv-sk-kpi__body">
            <span class="sv-skeleton" style="width: 70%; height: 18px"></span>
            <span class="sv-skeleton" style="width: 45%"></span>
          </div>
        </div>
      }
    </div>
    <div class="dash-grid">
      <div class="dash-card dash-col-8"><span class="sv-skeleton sv-sk-chart"></span></div>
      <div class="dash-card dash-col-4"><span class="sv-skeleton sv-sk-chart"></span></div>
    </div>
  `,
})
export class DashSkeleton {}
