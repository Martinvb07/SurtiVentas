import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { SellerRanking } from '../../reports/ranking/seller-ranking';
import { CommissionsService } from '../commissions.service';
import { Commission } from '../models/commission.model';

@Component({
  selector: 'app-my-commission',
  imports: [CurrencyPipe, DecimalPipe, MatIconModule, MatProgressBarModule, SellerRanking],
  templateUrl: './my-commission.html',
  styleUrl: './my-commission.scss',
})
export class MyCommission {
  private readonly commissionsService = inject(CommissionsService);

  protected readonly month = signal<string>(new Date().toISOString().slice(0, 7));
  protected readonly commission = signal<Commission | null>(null);
  protected readonly loading = signal(false);

  /** Progress bar value, capped at 100%. */
  protected readonly progress = computed(() => Math.min(this.commission()?.attainmentPct ?? 0, 100));

  /**
   * What's left to reach the goal and how much a day that takes, counting the
   * selling days (Monday to Saturday) left in the month, today included.
   */
  protected readonly pace = computed(() => {
    const c = this.commission();
    if (!c?.hasGoal || c.goalMet || !c.targetAmount) return null;
    const now = new Date();
    const current = now.toISOString().slice(0, 7) === this.month();
    if (!current) return null;
    const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    let days = 0;
    for (let d = now.getDate(); d <= last; d++) {
      if (new Date(now.getFullYear(), now.getMonth(), d).getDay() !== 0) days++;
    }
    const missing = c.targetAmount - c.achievedSales;
    return { missing, days, perDay: days > 0 ? missing / days : missing };
  });

  constructor() {
    effect(() => {
      const month = this.month();
      this.loading.set(true);
      this.commissionsService.getMyCommission(month).subscribe({
        next: (c) => {
          this.commission.set(c);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
    });
  }

  protected onMonthChange(value: string): void {
    if (value) {
      this.month.set(value);
    }
  }
}
