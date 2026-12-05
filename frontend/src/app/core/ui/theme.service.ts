import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';

export type ThemePreference = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'sv_theme';

function readPreference(): ThemePreference {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === 'light' || v === 'dark' || v === 'system' ? v : 'system';
  } catch {
    return 'system';
  }
}

/**
 * Light / dark / follow-the-system theme. The choice is remembered per device
 * and applied by toggling `sv-dark` on <html>; every colour in the app comes
 * from CSS custom properties that switch with that class.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly doc = inject(DOCUMENT);
  private readonly media =
    typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
  private readonly systemDark = signal(this.media?.matches ?? false);

  readonly preference = signal<ThemePreference>(readPreference());
  readonly isDark = computed(() =>
    this.preference() === 'system' ? this.systemDark() : this.preference() === 'dark',
  );

  private first = true;

  constructor() {
    this.media?.addEventListener('change', (e) => this.systemDark.set(e.matches));

    effect(() => {
      const dark = this.isDark();
      const root = this.doc.documentElement;
      if (!this.first) {
        root.classList.add('sv-theme-switching');
        setTimeout(() => root.classList.remove('sv-theme-switching'), 450);
      }
      this.first = false;
      root.classList.toggle('sv-dark', dark);
      this.doc
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', dark ? '#0d1b2b' : '#14304f');
    });
  }

  set(pref: ThemePreference): void {
    this.preference.set(pref);
    try {
      localStorage.setItem(STORAGE_KEY, pref);
    } catch {
      /* private mode: keep it for this session only */
    }
  }

  toggle(): void {
    this.set(this.isDark() ? 'light' : 'dark');
  }
}
