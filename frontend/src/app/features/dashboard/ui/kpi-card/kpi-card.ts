import { Component, Input, booleanAttribute } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CountUp } from '../../../../shared/ui/count-up/count-up';
import { formatMoney, formatMoneyCompact } from '../../../../shared/ui/money/money.pipe';

export type KpiTone = 'primary' | 'success' | 'warning' | 'danger' | 'neutral';

/**
 * A single headline metric tile used across every role dashboard. Numbers
 * count up when they arrive; money is shown short ("$ 684,0 M") with the full
 * amount in the tooltip so it never gets cut off.
 */
@Component({
  selector: 'app-kpi-card',
  imports: [NgTemplateOutlet, MatIconModule, MatTooltipModule, RouterLink, CountUp],
  templateUrl: './kpi-card.html',
  styleUrl: './kpi-card.scss',
})
export class KpiCard {
  @Input() label = '';
  @Input() value: string | number | null = '';
  @Input() icon = 'insights';
  @Input() tone: KpiTone = 'neutral';
  @Input() hint?: string;
  /** Treat the value as Colombian pesos. */
  @Input({ transform: booleanAttribute }) money = false;
  /** Makes the whole tile a link (e.g. to the filtered list). */
  @Input() route?: string;

  protected get numeric(): boolean {
    return typeof this.value === 'number';
  }

  protected readonly formatMoney = formatMoneyCompact;
  protected readonly formatCount = (n: number) => Math.round(n).toLocaleString('es-CO');

  protected get fullValue(): string {
    if (this.money && this.numeric) return formatMoney(this.value as number);
    return '';
  }
}
