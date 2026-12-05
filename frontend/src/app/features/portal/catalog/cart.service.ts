import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, of, switchMap } from 'rxjs';
import { Quote } from '../../pricing/pricing.model';
import { PortalService } from '../portal.service';
import { AuthService } from '../../../core/auth/auth.service';
import { CatalogProduct } from '../models/portal.model';

export interface CartLine {
  product: CatalogProduct;
  quantity: number;
}

const MAX_QTY = 9999;

/**
 * The store's shopping cart for the catalog. Kept per user on this device so a
 * half-built order survives closing the app; prices are refreshed from the
 * catalog every time it loads (the server always re-prices the order anyway).
 */
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly auth = inject(AuthService);
  private readonly items = signal<Record<number, CartLine>>({});
  private loadedFor: number | null = null;

  readonly lines = computed(() => Object.values(this.items()).filter((l) => l.quantity > 0));
  readonly count = computed(() => this.lines().length);
  readonly units = computed(() => this.lines().reduce((n, l) => n + l.quantity, 0));
  private readonly localTotal = computed(() => this.lines().reduce((sum, l) => sum + l.quantity * l.product.price, 0));
  /** Server price of the cart (volume discounts and combos included). */
  readonly quote = signal<Quote | null>(null);
  readonly total = computed(() => this.quote()?.total ?? this.localTotal());
  private readonly portal = inject(PortalService);

  constructor() {
    toObservable(this.lines)
      .pipe(
        debounceTime(400),
        switchMap((lines) =>
          lines.length && this.auth.currentUser()
            ? this.portal
                .quote(lines.map((l) => ({ productId: l.product.id, quantity: l.quantity })))
                .pipe(catchError(() => of(null)))
            : of(null),
        ),
      )
      .subscribe((q) => this.quote.set(q));
    effect(() => {
      const userId = this.auth.currentUser()?.id ?? null;
      if (userId !== this.loadedFor) {
        this.loadedFor = userId;
        this.items.set(this.read());
      }
    });
  }

  quantity(productId: number): number {
    return this.items()[productId]?.quantity ?? 0;
  }

  set(product: CatalogProduct, quantity: number): void {
    const qty = Math.max(0, Math.min(MAX_QTY, Math.floor(quantity || 0)));
    this.items.update((all) => {
      const next = { ...all };
      if (qty === 0) delete next[product.id];
      else next[product.id] = { product, quantity: qty };
      return next;
    });
    this.write();
  }

  add(product: CatalogProduct, delta = 1): void {
    this.set(product, this.quantity(product.id) + delta);
  }

  /** Refresh names/prices/availability from the latest catalog page. */
  refresh(products: CatalogProduct[]): void {
    const byId = new Map(products.map((p) => [p.id, p]));
    let changed = false;
    const next = { ...this.items() };
    for (const [id, line] of Object.entries(next)) {
      const fresh = byId.get(Number(id));
      if (fresh && (fresh.price !== line.product.price || fresh.available !== line.product.available)) {
        next[Number(id)] = { ...line, product: fresh };
        changed = true;
      }
    }
    if (changed) {
      this.items.set(next);
      this.write();
    }
  }

  clear(): void {
    this.items.set({});
    this.write();
  }

  private get key(): string {
    return `sv_cart:${this.auth.currentUser()?.id ?? 'anon'}`;
  }

  private read(): Record<number, CartLine> {
    try {
      const raw = localStorage.getItem(this.key);
      return raw ? (JSON.parse(raw) as Record<number, CartLine>) : {};
    } catch {
      return {};
    }
  }

  private write(): void {
    try {
      localStorage.setItem(this.key, JSON.stringify(this.items()));
    } catch {
      /* private mode / storage full: the cart still works for this session */
    }
  }
}
