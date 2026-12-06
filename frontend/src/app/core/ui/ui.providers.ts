import { registerLocaleData } from '@angular/common';
import localeEsCo from '@angular/common/locales/es-CO';
import { EnvironmentProviders, LOCALE_ID, Provider, inject, provideAppInitializer } from '@angular/core';

import { installResponsiveTables } from './responsive-tables';
import { ThemeService } from './theme.service';

registerLocaleData(localeEsCo);

/**
 * App-wide basics needed from the very first screen: Colombian Spanish
 * (dates, numbers), and the saved theme. The Material component defaults (dialogs, selects,
 * paginator, toasts…) live in {@link provideAppUi}, on the lazy /app route,
 * so the login screen doesn't download them.
 */
export function provideSurtiVentasUi(): (Provider | EnvironmentProviders)[] {
  return [
    { provide: LOCALE_ID, useValue: 'es-CO' },
    provideAppInitializer(() => {
      // Apply the saved light/dark theme before the first screen paints.
      inject(ThemeService);
      installResponsiveTables();
    }),
  ];
}
