import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { DeliveryService } from '../delivery.service';
import { CashClose, OpenCash, PAYMENT_LOOK } from '../models/delivery.model';
import { CashCloseDetailDialog } from './cash-close-detail-dialog';

/**
 * "Mi caja": what the driver collected since the last close, split into cash
 * (to hand over) and wallets/transfers (already in the bank), and the button
 * to close the day — declaring the cash they hand over so differences show up.
 */
@Component({
  selector: 'app-cash-close',
  imports: [CurrencyPipe, DatePipe, FormsModule, MatButtonModule, MatIconModule, EmptyState],
  templateUrl: './cash-close.html',
  styleUrl: './cash-close.scss',
})
export class CashClosePage {
  private readonly deliveries = inject(DeliveryService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  protected readonly look = PAYMENT_LOOK;

  protected readonly open = signal<OpenCash | null>(null);
  protected readonly history = signal<CashClose[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly declared = signal<number | null>(null);
  protected note = '';

  protected readonly difference = computed(() => {
    const o = this.open();
    const d = this.declared();
    return o && d !== null ? d - o.cashTotal : 0;
  });

  constructor() {
    this.load();
  }

  protected onDeclared(value: string | number): void {
    this.confirming.set(false);
    this.declared.set(value === '' || value === null ? null : Number(value));
  }

  /** Two taps on purpose: closing hands the money over and cannot be undone. */
  protected readonly confirming = signal(false);

  protected closeDay(): void {
    const d = this.declared();
    if (!this.open() || d === null || d < 0) return;
    if (!this.confirming()) {
      this.confirming.set(true);
      return;
    }
    this.saving.set(true);
    this.deliveries.closeCash(d, this.note.trim() || null).subscribe({
      next: () => {
        this.saving.set(false);
        this.confirming.set(false);
        this.note = '';
        this.declared.set(null);
        this.snackBar.open('Caja cerrada. Entrega el efectivo en la oficina.', 'Cerrar', { duration: 4000 });
        this.load();
      },
      error: (err) => {
        this.saving.set(false);
        this.confirming.set(false);
        this.snackBar.open(err.error?.message ?? 'No se pudo cerrar la caja', 'Cerrar', { duration: 4000 });
      },
    });
  }

  protected openClose(c: CashClose): void {
    this.dialog.open(CashCloseDetailDialog, {
      width: '560px',
      maxWidth: 'calc(100vw - 16px)',
      panelClass: 'sv-dialog',
      autoFocus: false,
      data: { id: c.id, canReceive: false },
    });
  }

  private load(): void {
    this.loading.set(true);
    this.deliveries.openCash().subscribe({
      next: (o) => {
        this.open.set(o);
        if (this.declared() === null && o.payments.length) this.declared.set(o.cashTotal);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
    this.deliveries.closes().subscribe({ next: (h) => this.history.set(h.slice(0, 10)), error: () => undefined });
  }
}
