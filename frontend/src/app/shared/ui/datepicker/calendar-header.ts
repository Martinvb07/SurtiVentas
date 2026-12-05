import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DateAdapter } from '@angular/material/core';
import { MatCalendar } from '@angular/material/datepicker';
import { MatIconModule } from '@angular/material/icon';

/**
 * SurtiVentas calendar header: month + year as a tappable title that drills
 * into the year grid, round prev/next buttons, and a "Hoy" shortcut that
 * picks today in one tap. Plugged into every mat-datepicker by the
 * `SvDatepickerHeader` directive.
 */
@Component({
  selector: 'sv-calendar-header',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="sv-cal-header">
      <button type="button" class="sv-cal-title" (click)="toggleView()" [attr.aria-label]="'Cambiar vista: ' + label()">
        @for (l of [label()]; track l) {
          <span class="sv-cal-label">{{ l }}</span>
        }
        <mat-icon [class.open]="view() !== 'month'">expand_more</mat-icon>
      </button>

      <div class="sv-cal-nav">
        <button type="button" class="sv-cal-icon" (click)="step(-1)" aria-label="Anterior">
          <mat-icon>chevron_left</mat-icon>
        </button>
        <button type="button" class="sv-cal-today" (click)="pickToday()" [disabled]="!todayAllowed()">Hoy</button>
        <button type="button" class="sv-cal-icon" (click)="step(1)" aria-label="Siguiente">
          <mat-icon>chevron_right</mat-icon>
        </button>
      </div>
    </div>
  `,
})
export class SvCalendarHeader<D> {
  private readonly calendar = inject<MatCalendar<D>>(MatCalendar);
  private readonly adapter = inject<DateAdapter<D>>(DateAdapter);

  private readonly tick = signal(0);
  protected readonly view = computed(() => (this.tick(), this.calendar.currentView));

  protected readonly label = computed(() => {
    this.tick();
    const date = this.calendar.activeDate;
    const year = this.adapter.getYear(date);
    if (this.calendar.currentView === 'multi-year') {
      const start = year - (year % 24);
      return `${start} – ${start + 23}`;
    }
    if (this.calendar.currentView === 'year') {
      return String(year);
    }
    const month = this.adapter.getMonthNames('long')[this.adapter.getMonth(date)];
    return `${month.charAt(0).toUpperCase()}${month.slice(1)} ${year}`;
  });

  protected readonly todayAllowed = computed(() => {
    this.tick();
    const today = this.adapter.today();
    const { minDate, maxDate, dateFilter } = this.calendar;
    if (minDate && this.adapter.compareDate(today, minDate) < 0) return false;
    if (maxDate && this.adapter.compareDate(today, maxDate) > 0) return false;
    return !dateFilter || dateFilter(today);
  });

  constructor() {
    const cdr = inject(ChangeDetectorRef);
    this.calendar.stateChanges.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(() => {
      this.tick.update((n) => n + 1);
      cdr.markForCheck();
    });
  }

  protected toggleView(): void {
    this.calendar.currentView = this.calendar.currentView === 'month' ? 'multi-year' : 'month';
    this.tick.update((n) => n + 1);
  }

  protected step(direction: 1 | -1): void {
    const date = this.calendar.activeDate;
    this.calendar.activeDate =
      this.calendar.currentView === 'month'
        ? this.adapter.addCalendarMonths(date, direction)
        : this.adapter.addCalendarYears(date, direction * (this.calendar.currentView === 'year' ? 1 : 24));
    this.tick.update((n) => n + 1);
  }

  protected pickToday(): void {
    const today = this.adapter.today();
    this.calendar.currentView = 'month';
    this.calendar.activeDate = today;
    this.calendar._dateSelected({ value: today, event: new MouseEvent('click') });
  }
}
