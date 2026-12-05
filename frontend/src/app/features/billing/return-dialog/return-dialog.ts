import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { BillingService } from '../billing.service';
import { CreditNote, Invoice, ReturnableLine } from '../models/invoice.model';

interface Row extends ReturnableLine {
  qty: number;
  restock: boolean;
}

const REASONS = ['Producto vencido', 'Llegó dañado', 'Error en el pedido', 'La tienda no lo pidió'];

/**
 * Register goods the store gives back: per product how many and whether they
 * go back to stock. Shows the credit and the new balance before saving.
 */
@Component({
  selector: 'app-return-dialog',
  imports: [CurrencyPipe, FormsModule, MatDialogModule, MatButtonModule, MatCheckboxModule, MatFormFieldModule, MatInputModule, MatIconModule],
  templateUrl: './return-dialog.html',
  styleUrl: './return-dialog.scss',
})
export class ReturnDialog {
  protected readonly invoice = inject<Invoice>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<ReturnDialog, CreditNote>);
  private readonly billing = inject(BillingService);

  protected readonly reasons = REASONS;
  protected readonly rows = signal<Row[] | null>(null);
  protected reason = '';
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly total = computed(() => (this.rows() ?? []).reduce((s, r) => s + r.qty * r.unitPrice, 0));
  protected readonly applied = computed(() => Math.min(this.total(), Math.max(0, this.invoice.balance)));
  protected readonly refund = computed(() => this.total() - this.applied());
  protected readonly units = computed(() => (this.rows() ?? []).reduce((s, r) => s + r.qty, 0));

  constructor() {
    this.billing.returnable(this.invoice.id).subscribe((lines) =>
      this.rows.set(lines.map((l) => ({ ...l, qty: 0, restock: true }))),
    );
  }

  protected setQty(row: Row, value: number): void {
    const qty = Math.max(0, Math.min(row.available, Math.floor(Number(value) || 0)));
    this.rows.update((rows) => (rows ?? []).map((r) => (r.productId === row.productId ? { ...r, qty } : r)));
  }

  protected setRestock(row: Row, restock: boolean): void {
    this.rows.update((rows) => (rows ?? []).map((r) => (r.productId === row.productId ? { ...r, restock } : r)));
  }

  protected pickReason(r: string): void {
    this.reason = r;
  }

  protected save(): void {
    const lines = (this.rows() ?? [])
      .filter((r) => r.qty > 0)
      .map((r) => ({ productId: r.productId, quantity: r.qty, restock: r.restock }));
    if (!lines.length) {
      this.error.set('Indica cuántas unidades devuelve la tienda.');
      return;
    }
    if (!this.reason.trim()) {
      this.error.set('Escribe el motivo de la devolución.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.billing.createCreditNote(this.invoice.id, { reason: this.reason.trim(), lines }).subscribe({
      next: (note) => this.ref.close(note),
      error: (err) => {
        this.saving.set(false);
        this.error.set(err.error?.message ?? 'No se pudo registrar la devolución');
      },
    });
  }
}
