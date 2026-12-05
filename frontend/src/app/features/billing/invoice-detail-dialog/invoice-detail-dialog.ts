import { CurrencyPipe, DatePipe, TitleCasePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { saveBlob } from '../../../shared/export/export.service';
import { ReturnDialog } from '../return-dialog/return-dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AuthService } from '../../../core/auth/auth.service';
import { Role } from '../../../core/auth/models/role.enum';
import { BillingService } from '../billing.service';
import { InvoicePrintService } from '../invoice-print.service';
import { StatusChip } from '../../../shared/ui/status-chip/status-chip';
import { CreditNote, Invoice, PaymentReceipt } from '../models/invoice.model';

export interface InvoiceDetailDialogData {
  invoice: Invoice;
}

@Component({
  selector: 'app-invoice-detail-dialog',
  imports: [
    CurrencyPipe,
    DatePipe,
    TitleCasePipe,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    StatusChip,
  ],
  templateUrl: './invoice-detail-dialog.html',
  styleUrl: './invoice-detail-dialog.scss',
})
export class InvoiceDetailDialog {
  protected readonly data = inject<InvoiceDetailDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<InvoiceDetailDialog, boolean>);
  private readonly dialog = inject(MatDialog);
  /** The invoice as it is now (refreshed after a return). */
  protected readonly inv = signal<Invoice>(this.data.invoice);
  protected readonly creditNotes = signal<CreditNote[]>([]);
  protected changed = false;
  private readonly billingService = inject(BillingService);
  private readonly authService = inject(AuthService);
  private readonly snackBar = inject(MatSnackBar);

  /** paymentId -> receipt (null once loaded with none, undefined while loading). */
  protected readonly receipts = signal<Record<number, PaymentReceipt | null>>({});
  protected readonly uploading = signal<number | null>(null);
  protected readonly printing = signal(false);
  private readonly printer = inject(InvoicePrintService);

  protected async print(): Promise<void> {
    this.printing.set(true);
    try {
      await this.printer.print(this.inv());
    } finally {
      this.printing.set(false);
    }
  }

  protected readonly canScan = computed(() => {
    const role = this.authService.currentUser()?.role;
    return role === Role.FACTURADOR || role === Role.ADMINISTRADOR;
  });

  constructor() {
    this.loadCreditNotes();
    for (const payment of this.data.invoice.payments) {
      this.billingService.getReceipt(payment.id).subscribe((receipt) =>
        this.receipts.update((map) => ({ ...map, [payment.id]: receipt })),
      );
    }
  }

  protected close(): void {
    this.ref.close(this.changed);
  }

  protected registerReturn(): void {
    this.dialog
      .open(ReturnDialog, { data: this.inv(), width: '680px', maxWidth: 'calc(100vw - 16px)', autoFocus: false })
      .afterClosed()
      .subscribe((note) => {
        if (!note) return;
        this.changed = true;
        this.snackBar.open(`Devolución ${note.noteNumber} registrada`, 'Cerrar', { duration: 3500 });
        this.billingService.getById(this.inv().id).subscribe((i) => this.inv.set(i));
        this.loadCreditNotes();
      });
  }

  protected creditNotePdf(n: CreditNote): void {
    this.billingService.creditNotePdf(n.id).subscribe((b) => saveBlob(b, `NotaCredito-${n.noteNumber}.pdf`));
  }

  private loadCreditNotes(): void {
    if (!this.canScan()) return;
    this.billingService.creditNotes(this.inv().id).subscribe({
      next: (n) => this.creditNotes.set(n),
      error: () => undefined,
    });
  }

  protected receiptFor(paymentId: number): PaymentReceipt | null | undefined {
    return this.receipts()[paymentId];
  }

  protected onFileSelected(event: Event, paymentId: number): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    this.uploading.set(paymentId);
    this.billingService.uploadReceipt(paymentId, file).subscribe({
      next: (receipt) => {
        this.receipts.update((map) => ({ ...map, [paymentId]: receipt }));
        this.uploading.set(null);
        input.value = '';
        this.snackBar.open(
          receipt.matched ? 'Comprobante conciliado: coincide con el abono' : 'Comprobante escaneado: revisar diferencia',
          'Cerrar',
          { duration: 4000 },
        );
      },
      error: (err) => {
        this.uploading.set(null);
        input.value = '';
        this.snackBar.open(err?.error?.message ?? 'No se pudo procesar el comprobante', 'Cerrar', { duration: 5000 });
      },
    });
  }

  protected viewReceipt(paymentId: number): void {
    this.billingService.getReceiptFile(paymentId).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      },
      error: () => this.snackBar.open('No se pudo abrir el comprobante', 'Cerrar', { duration: 4000 }),
    });
  }
}
