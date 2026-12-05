import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../../../core/auth/auth.service';

/** "Buenos días" / "Buenas tardes" / "Buenas noches" for a given hour. */
export function greetingFor(hour: number): { text: string; icon: string } {
  if (hour >= 5 && hour < 12) return { text: 'Buenos días', icon: 'wb_sunny' };
  if (hour >= 12 && hour < 19) return { text: 'Buenas tardes', icon: 'wb_twilight' };
  return { text: 'Buenas noches', icon: 'bedtime' };
}

/**
 * Welcome banner on top of every role dashboard: greeting by time of day with
 * the user's first name, today's date, the panel name and optional actions
 * (projected content).
 */
@Component({
  selector: 'sv-dash-hero',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="hero">
      <div class="hero__deco" aria-hidden="true">
        <span></span><span></span><span></span>
      </div>
      <div class="hero__text">
        <div class="hero__kicker">
          <mat-icon class="hero__sun">{{ greeting.icon }}</mat-icon>
          {{ todayLabel }}
        </div>
        <h1 class="hero__title">{{ greeting.text }}, {{ firstName() }}</h1>
        <p class="hero__sub">
          <strong>{{ panel() }}</strong>
          @if (sub()) {
            · {{ sub() }}
          }
        </p>
      </div>
      <div class="hero__actions"><ng-content /></div>
    </div>
  `,
  styleUrl: './dash-hero.scss',
})
export class DashHero {
  private readonly auth = inject(AuthService);

  readonly panel = input.required<string>();
  readonly sub = input<string>();
  /** Overrides the name (e.g. the store name on the buyer portal). */
  readonly name = input<string | null>();

  protected readonly today = new Date();
  protected readonly greeting = greetingFor(this.today.getHours());
  /** "Viernes 4 de diciembre": only the first letter upper-case. */
  protected readonly todayLabel = ((d) => d.charAt(0).toUpperCase() + d.slice(1))(
    formatDate(this.today, "EEEE d 'de' MMMM", inject(LOCALE_ID)),
  );
  protected readonly firstName = computed(() => {
    const full = this.name() || this.auth.currentUser()?.fullName || '';
    return this.name() ? full : full.split(' ')[0];
  });
}
