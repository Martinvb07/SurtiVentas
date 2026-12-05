import { WritableSignal, effect, signal } from '@angular/core';

const PREFIX = 'sv_filter:';

/**
 * A signal whose value survives navigation and app restarts (localStorage).
 * Used for list filters so "Bebidas" stays selected when you come back to
 * Productos. Must be created in an injection context (field initialiser or
 * constructor).
 *
 *   protected readonly status = persistedSignal<OrderStatus | null>('orders.status', null);
 */
export function persistedSignal<T>(key: string, initial: T): WritableSignal<T> {
  const storageKey = PREFIX + key;
  let start = initial;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw !== null) start = JSON.parse(raw) as T;
  } catch {
    /* corrupted or unavailable storage: use the default */
  }
  const s = signal<T>(start);
  effect(() => {
    const value = s();
    try {
      if (value === initial || value === null || value === '') localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, JSON.stringify(value));
    } catch {
      /* ignore */
    }
  });
  return s;
}

/** Clears every remembered filter (on logout, so the next user starts clean). */
export function clearPersistedFilters(): void {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}
