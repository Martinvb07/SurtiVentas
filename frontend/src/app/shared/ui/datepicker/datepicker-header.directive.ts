import { Directive, inject } from '@angular/core';
import { MatDatepicker, MatDatepickerModule } from '@angular/material/datepicker';

import { SvCalendarHeader } from './calendar-header';

/** Gives every `<mat-datepicker>` in the importing component the SurtiVentas header. */
@Directive({ selector: 'mat-datepicker' })
export class SvDatepickerHeader {
  constructor() {
    inject(MatDatepicker).calendarHeaderComponent = SvCalendarHeader;
  }
}

/** Import this instead of `MatDatepickerModule` to get the styled datepicker. */
export const SV_DATEPICKER = [MatDatepickerModule, SvDatepickerHeader] as const;
