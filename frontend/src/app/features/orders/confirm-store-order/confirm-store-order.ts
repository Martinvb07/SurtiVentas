import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Observable, of, switchMap } from 'rxjs';
import { PresaleCacheService } from '../../../core/offline/presale-cache.service';
import { StatusChip } from '../../../shared/ui/status-chip/status-chip';
import { Product } from '../../catalog/models/product.model';
import { Order } from '../models/order.model';
import { OrdersService } from '../orders.service';

export interface ConfirmStoreOrderData {
  order: Order;
}

/** What happened: the order was confirmed, rejected, or the dialog was just closed. */
export type ConfirmStoreOrderResult = 'confirmed' | 'rejected' | undefined;

interface EditLine {
  productId: number;
  name: string;
  sku: string;
  price: number;
  quantity: number;
  /** Added by the salesperson (not in the store's original order). */
  added: boolean;
}

/**
 * The salesperson reviews a store's catalog order: adjusts quantities, adds the
 * promo of the week, and confirms it (→ CREADO, goes to billing) or rejects it.
 */
@Component({
  selector: 'app-confirm-store-order',
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatAutocompleteModule,
    StatusChip,
  ],
  templateUrl: './confirm-store-order.html',
  styleUrl: './confirm-store-order.scss',
})
export class ConfirmStoreOrder {
  protected readonly data = inject<ConfirmStoreOrderData>(MAT_DIALOG_DATA);
  private readonly orders = inject(OrdersService);
  private readonly ref = inject(MatDialogRef<ConfirmStoreOrder, ConfirmStoreOrderResult>);

  protected readonly lines = signal<EditLine[]>(
    this.data.order.lines.map((l) => ({
      productId: l.productId,
      name: l.productName,
      sku: l.productSku,
      price: l.unitPrice,
      quantity: l.quantity,
      added: false,
    })),
  );
  private readonly original = JSON.stringify(this.lines().map((l) => [l.productId, l.quantity]));

  protected readonly products = signal<Product[]>([]);
  protected readonly query = signal('');
  protected readonly note = signal('');
  protected readonly busy = signal<'confirm' | 'reject' | null>(null);
  protected readonly rejecting = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly total = computed(() => this.lines().reduce((s, l) => s + l.price * l.quantity, 0));
  protected readonly changed = computed(
    () => JSON.stringify(this.lines().map((l) => [l.productId, l.quantity])) !== this.original,
  );
  protected readonly suggestions = computed(() => {
    const q = this.query().toLowerCase().trim();
    const inOrder = new Set(this.lines().map((l) => l.productId));
    return this.products()
      .filter((p) => p.active && !inOrder.has(p.id))
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q))
      .slice(0, 8);
  });

  constructor() {
    inject(PresaleCacheService)
      .getProducts()
      .subscribe((p) => this.products.set(p));
  }

  protected step(line: EditLine, delta: number): void {
    this.lines.update((all) =>
      all
        .map((l) => (l.productId === line.productId ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0),
    );
  }

  protected addProduct(product: Product): void {
    this.lines.update((all) => [
      ...all,
      { productId: product.id, name: product.name, sku: product.sku, price: product.price, quantity: 1, added: true },
    ]);
    this.query.set('');
  }

  protected confirm(): void {
    if (!this.lines().length) {
      this.error.set('El pedido debe tener al menos un producto.');
      return;
    }
    this.busy.set('confirm');
    this.error.set(null);
    const id = this.data.order.id;
    const save$: Observable<unknown> = this.changed()
      ? this.orders.updateLines(
          id,
          this.lines().map((l) => ({ productId: l.productId, quantity: l.quantity })),
        )
      : of(null);
    save$
      .pipe(
        switchMap(() =>
          this.orders.transition(id, {
            targetStatus: 'CREADO',
            note: this.note().trim() || (this.changed() ? 'Confirmado con ajustes del vendedor' : 'Confirmado por el vendedor'),
          }),
        ),
      )
      .subscribe({
        next: () => this.ref.close('confirmed'),
        error: (err) => {
          this.busy.set(null);
          this.error.set(err.error?.message ?? 'No se pudo confirmar el pedido.');
        },
      });
  }

  protected reject(): void {
    if (!this.rejecting()) {
      this.rejecting.set(true);
      return;
    }
    this.busy.set('reject');
    this.error.set(null);
    this.orders
      .transition(this.data.order.id, {
        targetStatus: 'CANCELADO',
        note: this.note().trim() || 'Rechazado por el vendedor',
      })
      .subscribe({
        next: () => this.ref.close('rejected'),
        error: (err) => {
          this.busy.set(null);
          this.error.set(err.error?.message ?? 'No se pudo rechazar el pedido.');
        },
      });
  }
}
