import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Promotion } from '../../pricing/pricing.model';
import { persistedSignal } from '../../../shared/ui/persisted/persisted-signal';
import { CatalogProduct, PortalSummary } from '../models/portal.model';
import { PortalService } from '../portal.service';
import { CartDialog } from './cart-dialog';
import { CartService } from './cart.service';
import { productLook } from './product-look';

const ALL = 'Todo';
const USUAL = 'Lo que más pido';

/**
 * Store catalog: the store browses products, fills a cart and sends the order
 * to its salesperson, who reviews and confirms it (POR_CONFIRMAR → CREADO).
 * Every product is loaded once and filtered locally so search feels instant.
 */
@Component({
  selector: 'app-catalog',
  imports: [CurrencyPipe, MatButtonModule, MatIconModule, MatTooltipModule, EmptyState],
  templateUrl: './catalog.html',
  styleUrl: './catalog.scss',
})
export class Catalog {
  private readonly portal = inject(PortalService);
  private readonly dialog = inject(MatDialog);
  protected readonly cart = inject(CartService);
  protected readonly look = productLook;

  protected readonly products = signal<CatalogProduct[]>([]);
  protected readonly summary = signal<PortalSummary | null>(null);
  protected readonly combos = signal<Promotion[]>([]);
  private readonly snackBar = inject(MatSnackBar);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly search = signal('');
  protected readonly category = persistedSignal<string>('catalog.category', ALL);

  protected readonly hasUsual = computed(() => this.products().some((p) => p.usualQuantity > 0));

  protected readonly categories = computed(() => {
    const names = [...new Set(this.products().map((p) => p.categoryName ?? 'Otros'))].sort((a, b) =>
      a.localeCompare(b, 'es'),
    );
    return [...(this.hasUsual() ? [USUAL] : []), ALL, ...names];
  });

  protected readonly visible = computed(() => {
    const q = normalize(this.search());
    const cat = this.category();
    let list = this.products();
    if (cat === USUAL) {
      list = list.filter((p) => p.usualQuantity > 0).sort((a, b) => b.usualQuantity - a.usualQuantity);
    } else if (cat !== ALL) {
      list = list.filter((p) => (p.categoryName ?? 'Otros') === cat);
    }
    if (q) list = list.filter((p) => normalize(`${p.name} ${p.sku} ${p.categoryName ?? ''}`).includes(q));
    return list;
  });

  constructor() {
    this.portal.summary().subscribe({ next: (s) => this.summary.set(s), error: () => undefined });
    this.portal.combos().subscribe({ next: (c) => this.combos.set(c), error: () => undefined });
    this.portal.catalog({ size: 1000 }).subscribe({
      next: (page) => {
        this.products.set(page.content);
        this.cart.refresh(page.content);
        if (!this.categories().includes(this.category())) this.category.set(this.hasUsual() ? USUAL : ALL);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }

  protected onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  protected setQty(p: CatalogProduct, event: Event): void {
    this.cart.set(p, Number((event.target as HTMLInputElement).value));
  }

  protected openCart(): void {
    this.dialog
      .open(CartDialog, {
        width: '560px',
        maxWidth: 'calc(100vw - 24px)',
        panelClass: 'sv-dialog',
        data: { summary: this.summary() },
        autoFocus: false,
      })
      .afterClosed()
      .subscribe((sent) => {
        if (sent) this.portal.summary().subscribe((s) => this.summary.set(s));
      });
  }

  protected comboItems(c: Promotion): string {
    return c.items.map((i) => (i.quantity > 1 ? `${i.quantity} ` : '') + i.productName).join(' + ');
  }

  protected canAddCombo(c: Promotion): boolean {
    return c.items.every((i) => this.products().some((p) => p.id === i.productId));
  }

  /** Puts one set of the combo in the cart; the discount shows in the total. */
  protected addCombo(c: Promotion): void {
    for (const i of c.items) {
      const p = this.products().find((x) => x.id === i.productId);
      if (p) this.cart.add(p, i.quantity);
    }
    this.snackBar.open(`${c.name} agregado`, 'Ver pedido', { duration: 3000 }).onAction().subscribe(() => this.openCart());
  }
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();
}
