import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { DeliveryService } from '../delivery.service';
import { CashClose, PAYMENT_LOOK } from '../models/delivery.model';

export interface CashCloseDetailData {
  id: number;
  /** The office (biller/admin) can mark a pending close as received. */
  canReceive: boolean;
}

/** One cash close with every payment in it; the office receives it from here. */
@Component({
  selector: 'app-cash-close-detail-dialog',
  imports: [CurrencyPipe, DatePipe, FormsModule, MatDialogModule, MatButtonModule, MatIconModule],
  template: `
    <h2 mat-dialog-title class="cc-title">
      <mat-icon>account_balance_wallet</mat-icon>
      Cierre de caja
      @if (close(); as c) {
        <span class="cc-badge" [class.is-ok]="c.status === 'RECIBIDO'">{{ c.status === 'RECIBIDO' ? 'Recibido' : 'Por recibir' }}</span>
      }
    </h2>
    <mat-dialog-content>
      @if (close(); as c) {
        <p class="cc-sub">{{ c.driverName }} · {{ c.closeDate | date: "EEEE d 'de' MMMM" }} · {{ c.createdAt | date: 'h:mm a' }}</p>

        <div class="cc-kpis">
          <div><small>Total cobrado</small><strong class="numeric">{{ c.total | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong></div>
          <div><small>Efectivo esperado</small><strong class="numeric">{{ c.cashTotal | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong></div>
          <div><small>Efectivo entregado</small><strong class="numeric">{{ c.declaredCash | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong></div>
          <div [class.is-bad]="c.difference < 0" [class.is-good]="c.difference > 0">
            <small>{{ c.difference < 0 ? 'Faltante' : c.difference > 0 ? 'Sobrante' : 'Diferencia' }}</small>
            <strong class="numeric">{{ (c.difference < 0 ? -c.difference : c.difference) | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong>
          </div>
        </div>

        @if (c.byMethod?.length) {
          <div class="cc-methods">
            @for (m of c.byMethod; track m.method) {
              <span class="cc-method" [style.--c]="look[m.method].color">
                <mat-icon>{{ look[m.method].icon }}</mat-icon>
                {{ look[m.method].label }} · {{ m.count }}
                <strong class="numeric">{{ m.amount | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong>
              </span>
            }
          </div>
        }

        <ul class="cc-lines">
          @for (p of c.payments; track p.paymentId) {
            <li>
              <mat-icon [style.color]="look[p.method].color">{{ look[p.method].icon }}</mat-icon>
              <div>
                <strong>{{ p.customerName }}</strong>
                <span class="numeric">{{ p.orderNumber }} · {{ look[p.method].label }}@if (p.reference) { · {{ p.reference }} } · {{ p.paidAt | date: 'h:mm a' }}</span>
              </div>
              <strong class="numeric">{{ p.amount | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong>
            </li>
          }
        </ul>

        @if (c.note) {
          <p class="cc-note"><mat-icon>chat</mat-icon><span><b>Conductor:</b> {{ c.note }}</span></p>
        }
        @if (c.status === 'RECIBIDO') {
          <p class="cc-note is-ok">
            <mat-icon>verified</mat-icon>
            <span>Recibido por <b>{{ c.receivedByName }}</b> el {{ c.receivedAt | date: "d MMM, h:mm a" }}@if (c.receivedNote) { — {{ c.receivedNote }} }</span>
          </p>
        } @else if (data.canReceive) {
          <label class="cc-field">
            <span>Nota al recibir <small>(opcional)</small></span>
            <input type="text" [(ngModel)]="note" placeholder="Ej: Se contó el efectivo con el conductor" />
          </label>
        }
        @if (error()) {
          <p class="cc-note is-bad"><mat-icon>error_outline</mat-icon><span>{{ error() }}</span></p>
        }
      } @else {
        <div class="sv-skeleton" style="height: 220px"></div>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button (click)="ref.close(changed)">Cerrar</button>
      @if (data.canReceive && close()?.status === 'PENDIENTE') {
        <button mat-flat-button class="new-button" (click)="receive()" [disabled]="saving()">
          <mat-icon>price_check</mat-icon>
          {{ saving() ? 'Guardando…' : 'Recibí el dinero' }}
        </button>
      }
    </mat-dialog-actions>
  `,
  styleUrl: './cash-close.scss',
})
export class CashCloseDetailDialog {
  protected readonly data = inject<CashCloseDetailData>(MAT_DIALOG_DATA);
  protected readonly ref = inject(MatDialogRef<CashCloseDetailDialog>);
  private readonly deliveries = inject(DeliveryService);
  protected readonly look = PAYMENT_LOOK;

  protected readonly close = signal<CashClose | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected note = '';
  protected changed = false;

  constructor() {
    this.deliveries.close(this.data.id).subscribe((c) => this.close.set(c));
  }

  protected receive(): void {
    this.saving.set(true);
    this.deliveries.receive(this.data.id, this.note.trim() || null).subscribe({
      next: (c) => {
        this.saving.set(false);
        this.changed = true;
        this.close.set(c);
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(err.error?.message ?? 'No se pudo registrar.');
      },
    });
  }
}
