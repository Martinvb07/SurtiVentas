import { EnvironmentProviders, Provider, inject, provideEnvironmentInitializer } from '@angular/core';
import { DateAdapter, MAT_DATE_LOCALE, provideNativeDateAdapter } from '@angular/material/core';
import { MAT_DIALOG_DEFAULT_OPTIONS, MatDialog } from '@angular/material/dialog';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MatIconRegistry } from '@angular/material/icon';
import { MatPaginatorIntl } from '@angular/material/paginator';
import { MAT_SELECT_CONFIG } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MAT_TOOLTIP_DEFAULT_OPTIONS } from '@angular/material/tooltip';
import { SvDateAdapter } from '../../shared/ui/datepicker/sv-date-adapter';
import { ShortcutsService } from '../../shared/ui/shortcuts/shortcuts.service';
import { SpanishPaginatorIntl } from './paginator-intl';
import { SvSnackBar } from './toast';

/**
 * What every screen with Material needs, the login ones included: outlined
 * form fields and mat-icon drawing with the self-hosted Material Symbols
 * Rounded font (instead of the legacy "material-icons" one from Google Fonts).
 */
export const BASE_UI: (Provider | EnvironmentProviders)[] = [
  {
    provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
    useValue: { appearance: 'outline', subscriptSizing: 'dynamic' },
  },
  provideEnvironmentInitializer(() =>
    inject(MatIconRegistry).setDefaultFontSetClass('material-symbols-rounded'),
  ),
];

/**
 * Material defaults for everything behind the login, provided on the lazy
 * /app route so they stay out of the first download. MatDialog and the
 * shortcuts service are provided here too, so the dialogs they open pick up
 * these defaults instead of the root ones.
 */
export function provideAppUi(): (Provider | EnvironmentProviders)[] {
  return [
    ...BASE_UI,
    // Datepickers in Colombian format (d/m/aaaa).
    { provide: MAT_DATE_LOCALE, useValue: 'es-CO' },
    ...provideNativeDateAdapter(),
    { provide: DateAdapter, useClass: SvDateAdapter },
    { provide: MatPaginatorIntl, useClass: SpanishPaginatorIntl },
    // Every snackBar.open(...) renders the SurtiVentas toast.
    { provide: MatSnackBar, useExisting: SvSnackBar },
    { provide: MAT_SELECT_CONFIG, useValue: { overlayPanelClass: 'sv-select-overlay' } },
    {
      provide: MAT_DIALOG_DEFAULT_OPTIONS,
      useValue: {
        panelClass: 'sv-dialog',
        backdropClass: 'sv-backdrop',
        hasBackdrop: true,
        autoFocus: 'first-tabbable',
        restoreFocus: true,
      },
    },
    {
      provide: MAT_TOOLTIP_DEFAULT_OPTIONS,
      useValue: { showDelay: 250, hideDelay: 0, touchendHideDelay: 1000 },
    },
    MatDialog,
    ShortcutsService,
  ];
}
