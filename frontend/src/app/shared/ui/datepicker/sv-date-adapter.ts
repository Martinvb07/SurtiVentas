import { Injectable } from '@angular/core';
import { NativeDateAdapter } from '@angular/material/core';

/**
 * Native date adapter that understands dates typed the Colombian way
 * (dd/mm/yyyy, dd-mm-yyyy, dd.mm.yy). The stock adapter hands typed text to
 * Date.parse, which reads "15/12/2027" as month 15 and rejects it.
 */
@Injectable()
export class SvDateAdapter extends NativeDateAdapter {
  override parse(value: unknown, parseFormat?: unknown): Date | null {
    if (typeof value === 'string') {
      const m = value.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
      if (m) {
        const day = +m[1];
        const month = +m[2] - 1;
        let year = +m[3];
        if (year < 100) year += 2000;
        const date = new Date(year, month, day);
        return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day
          ? date
          : this.invalid();
      }
    }
    return super.parse(value, parseFormat);
  }
}
