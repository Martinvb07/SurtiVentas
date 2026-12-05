import { registerLocaleData } from '@angular/common';
import localeEsCo from '@angular/common/locales/es-CO';
import { EnvironmentProviders, LOCALE_ID, Provider, inject, provideAppInitializer } from '@angular/core';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { MAT_DIALOG_DEFAULT_OPTIONS } from '@angular/material/dialog';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MatIconRegistry } from '@angular/material/icon';
import { MatPaginatorIntl } from '@angular/material/paginator';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MAT_SELECT_CONFIG } from '@angular/material/select';
import { MAT_TOOLTIP_DEFAULT_OPTIONS } from '@angular/material/tooltip';

import { SpanishPaginatorIntl } from './paginator-intl';
import { installResponsiveTables } from './responsive-tables';
import { ThemeService } from './theme.service';
import { SvSnackBar } from './toast';

registerLocaleData(localeEsCo);

/**
 * App-wide UI defaults: Colombian Spanish everywhere (dates, numbers,
 * paginator), the self-hosted Material Symbols Rounded icon font, and the
 * SurtiVentas overlay panel classes that the global stylesheet animates.
 */
export function provideSurtiVentasUi(): (Provider | EnvironmentProviders)[] {
  return [
    { provide: LOCALE_ID, useValue: 'es-CO' },
    { provide: MAT_DATE_LOCALE, useValue: 'es-CO' },
    { provide: MatPaginatorIntl, useClass: SpanishPaginatorIntl },
    // Every snackBar.open(...) renders the SurtiVentas toast.
    SvSnackBar,
    { provide: MatSnackBar, useExisting: SvSnackBar },
    {
      provide: MAT_FORM_FIELD_DEFAULT_OPTIONS,
      useValue: { appearance: 'outline', subscriptSizing: 'dynamic' },
    },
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
    provideAppInitializer(() => {
      // mat-icon renders ligatures with this font class instead of the
      // legacy "material-icons" one (which needed Google Fonts online).
      inject(MatIconRegistry).setDefaultFontSetClass('material-symbols-rounded');
      // Apply the saved light/dark theme before the first screen paints.
      inject(ThemeService);
      installResponsiveTables();
    }),
  ];
}
