import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { Order } from '../../orders/models/order.model';
import { PortalSummary } from '../models/portal.model';
import { PortalService } from '../portal.service';
import { CartService } from './cart.service';

export interface CartDialogData {
  summary: PortalSummary | null;
}

function newRequestId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Review the cart and send it; then a confirmation telling who will confirm it. */
@Component({
  selector: 'app-cart-dialog',
  imports: [CurrencyPipe, MatDialogModule, MatButtonModule, MatIconModule],
  template: `
    @if (sent(); as order) {
      <div class="cd-done">
        <div class="cd-done__icon"><mat-icon>check_circle</mat-icon></div>
        <h2>¡Pedido enviado!</h2>
        <p class="numeric">{{ order.orderNumber }} · {{ order.totalAmount | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</p>
        @if (order.status === 'POR_CONFIRMAR') {
          <p>
            Le llegó a <strong>{{ order.sellerName }}</strong>, tu vendedor. Te avisamos cuando lo confirme; si
            necesitas cambiar algo, puedes cancelarlo mientras tanto desde <em>Mis pedidos</em>.
          </p>
        } @else {
          <p>Ya está en proceso. Puedes seguirlo paso a paso desde <em>Mis pedidos</em>.</p>
        }
        <div class="cd-done__actions">
          <button mat-stroked-button (click)="close()">Seguir comprando</button>
          <button mat-flat-button class="new-button" (click)="goToOrders()">Ver mis pedidos</button>
        </div>
      </div>
    } @else {
      <h2 mat-dialog-title class="cd-title">
        <mat-icon>shopping_basket</mat-icon>
        Tu pedido
      </h2>
      <mat-dialog-content>
        @if (cart.lines().length) {
          <ul class="cd-lines">
            @for (l of cart.lines(); track l.product.id) {
              <li>
                <div class="cd-line__main">
                  <strong>{{ l.product.name }}</strong>
                  @let q = quoted(l.product.id);
                  <span class="numeric">
                    {{ (q?.unitPrice ?? l.product.price) | currency: 'COP' : 'symbol-narrow' : '1.0-0' }} c/u
                    @if (q && q.unitPrice < q.listPrice) {
                      <s>{{ q.listPrice | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</s>
                    }
                    @if (!l.product.available) {
                      · <em class="cd-out">sin stock ahora</em>
                    }
                  </span>
                  @if (q?.note) {
                    <span class="cd-note"><mat-icon>local_offer</mat-icon>{{ q!.note }}</span>
                  } @else if (q?.hint) {
                    <span class="cd-hint"><mat-icon>tips_and_updates</mat-icon>{{ q!.hint }}</span>
                  }
                </div>
                <div class="cd-stepper">
                  <button mat-icon-button (click)="cart.add(l.product, -1)" [attr.aria-label]="'Quitar uno de ' + l.product.name">
                    <mat-icon>{{ l.quantity === 1 ? 'delete_outline' : 'remove' }}</mat-icon>
                  </button>
                  <span class="numeric">{{ l.quantity }}</span>
                  <button mat-icon-button (click)="cart.add(l.product)" [attr.aria-label]="'Agregar uno de ' + l.product.name">
                    <mat-icon>add</mat-icon>
                  </button>
                </div>
                <span class="cd-line__total numeric">{{ (quoted(l.product.id)?.subtotal ?? l.quantity * l.product.price) | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</span>
              </li>
            }
          </ul>

          @if (cart.quote(); as q) {
            @for (c of q.combos; track c.promotionId) {
              <div class="cd-combo">
                <mat-icon>redeem</mat-icon>
                <span>{{ c.name }}{{ c.times > 1 ? ' ×' + c.times : '' }}</span>
                <strong class="numeric">− {{ c.discount | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong>
              </div>
            }
            @if (q.savings > 0) {
              <p class="cd-savings"><mat-icon>savings</mat-icon>Te ahorras {{ q.savings | currency: 'COP' : 'symbol-narrow' : '1.0-0' }} en este pedido</p>
            }
          }
          <div class="cd-total">
            <span>Total</span>
            <strong class="numeric">{{ cart.total() | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong>
          </div>

          @if (overCredit()) {
            <p class="cd-msg is-warn">
              <mat-icon>info</mat-icon>
              Este pedido supera tu cupo disponible ({{ data.summary!.availableCredit | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}).
              Igual puedes enviarlo; tu vendedor lo revisará contigo.
            </p>
          }
          <p class="cd-msg">
            <mat-icon>badge</mat-icon>
            @if (data.summary?.sellerName; as seller) {
              <span><strong>{{ seller }}</strong> revisa tu pedido, te puede sugerir productos en promoción y lo confirma.</span>
            } @else {
              <span>Tu pedido pasa directo a facturación.</span>
            }
          </p>
          @if (error()) {
            <p class="cd-msg is-error"><mat-icon>error_outline</mat-icon>{{ error() }}</p>
          }
        } @else {
          <p class="cd-empty">Tu pedido está vacío.</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button (click)="close()">Seguir comprando</button>
        <button mat-flat-button class="new-button" (click)="send()" [disabled]="sending() || !cart.lines().length">
          <mat-icon>send</mat-icon>
          {{ sending() ? 'Enviando…' : 'Enviar pedido' }}
        </button>
      </mat-dialog-actions>
    }
  `,
  styleUrl: './cart-dialog.scss',
})
export class CartDialog {
  protected readonly data = inject<CartDialogData>(MAT_DIALOG_DATA);
  protected readonly cart = inject(CartService);
  private readonly portal = inject(PortalService);
  private readonly router = inject(Router);
  private readonly ref = inject(MatDialogRef<CartDialog>);

  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly sent = signal<Order | null>(null);
  /** Same key for retries of this cart, so a flaky network never duplicates the order. */
  private requestId = newRequestId();

  protected quoted(productId: number) {
    return this.cart.quote()?.lines.find((l) => l.productId === productId) ?? null;
  }

  protected readonly overCredit = computed(() => {
    const s = this.data.summary;
    return !!s && s.creditLimit > 0 && this.cart.total() > s.availableCredit;
  });

  protected send(): void {
    const lines = this.cart.lines().map((l) => ({ productId: l.product.id, quantity: l.quantity }));
    if (!lines.length) return;
    this.sending.set(true);
    this.error.set(null);
    this.portal.placeOrder(lines, this.requestId).subscribe({
      next: (order) => {
        this.sending.set(false);
        this.cart.clear();
        this.requestId = newRequestId();
        this.sent.set(order);
      },
      error: (err) => {
        this.sending.set(false);
        this.error.set(err.error?.message ?? 'No se pudo enviar el pedido. Intenta de nuevo.');
      },
    });
  }

  protected close(): void {
    this.ref.close(!!this.sent());
  }

  protected goToOrders(): void {
    this.ref.close(true);
    void this.router.navigateByUrl('/app/portal/orders');
  }
}
