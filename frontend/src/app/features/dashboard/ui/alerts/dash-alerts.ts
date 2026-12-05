import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';

export interface DashAlert {
  icon: string;
  tone: 'danger' | 'warning' | 'info';
  /** Bold count or headline, e.g. "5 productos". */
  title: string;
  /** Rest of the sentence, e.g. "con stock bajo". */
  text: string;
  route: string;
  /** Filters to pre-select on the destination list (persisted filter keys). */
  filters?: Record<string, unknown>;
}

/**
 * A strip of actionable alerts ("5 productos con stock bajo", "3 facturas
 * vencidas"). Each one jumps to the list it talks about, with the matching
 * filter already applied.
 */
@Component({
  selector: 'sv-dash-alerts',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (alerts().length) {
      <div class="alerts" role="list">
        @for (a of alerts(); track a.title + a.text; let i = $index) {
          <button
            type="button"
            role="listitem"
            class="alert"
            [class]="'alert alert--' + a.tone"
            [style.animation-delay.ms]="i * 70"
            (click)="open(a)"
          >
            <span class="alert__icon"><mat-icon>{{ a.icon }}</mat-icon></span>
            <span class="alert__text"><strong>{{ a.title }}</strong> {{ a.text }}</span>
            <mat-icon class="alert__go">arrow_forward</mat-icon>
          </button>
        }
      </div>
    }
  `,
  styles: `
    .alerts {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 10px;
    }
    .alert {
      --a-c: var(--sv-danger);
      --a-bg: var(--sv-danger-bg);
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 14px;
      border-radius: 14px;
      border: 1px solid color-mix(in srgb, var(--a-c) 25%, transparent);
      background: var(--a-bg);
      color: var(--sv-ink);
      font: inherit;
      font-size: 13px;
      text-align: left;
      cursor: pointer;
      animation: sv-fade-up 0.45s var(--sv-ease-out) both;
      transition: transform var(--sv-dur) var(--sv-ease-spring), box-shadow var(--sv-dur);
    }
    .alert:hover {
      transform: translateY(-2px);
      box-shadow: var(--sv-shadow-md);
    }
    .alert:hover .alert__go {
      transform: translateX(3px);
      opacity: 1;
    }
    .alert--warning { --a-c: var(--sv-warning); --a-bg: var(--sv-warning-bg); }
    .alert--info { --a-c: var(--sv-info); --a-bg: var(--sv-info-bg); }
    .alert__icon {
      position: relative;
      flex: none;
      width: 34px;
      height: 34px;
      border-radius: 10px;
      display: grid;
      place-items: center;
      color: #fff;
      background: var(--a-c);
    }
    .alert__icon mat-icon {
      font-size: 20px;
      width: 20px;
      height: 20px;
      font-variation-settings: 'FILL' 1;
    }
    .alert--danger .alert__icon::after {
      content: '';
      position: absolute;
      inset: -3px;
      border-radius: 12px;
      border: 2px solid var(--a-c);
      animation: sv-ping 2s var(--sv-ease-out) infinite;
    }
    .alert__text {
      flex: 1;
      color: var(--sv-text-secondary);
    }
    .alert__text strong {
      color: var(--sv-ink);
      font-weight: 800;
    }
    .alert__go {
      flex: none;
      font-size: 18px;
      width: 18px;
      height: 18px;
      color: var(--a-c);
      opacity: 0.6;
      transition: transform var(--sv-dur) var(--sv-ease-out), opacity var(--sv-dur);
    }
  `,
})
export class DashAlerts {
  private readonly router = inject(Router);
  readonly alerts = input<DashAlert[]>([]);

  protected open(alert: DashAlert): void {
    try {
      for (const [key, value] of Object.entries(alert.filters ?? {})) {
        localStorage.setItem('sv_filter:' + key, JSON.stringify(value));
      }
    } catch {
      /* storage unavailable: just navigate */
    }
    void this.router.navigateByUrl(alert.route);
  }
}
