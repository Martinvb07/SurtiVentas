import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { saveBlob } from '../../../shared/export/export.service';
import { BillingService } from '../billing.service';
import { CollectionService, ago, openWhatsapp, whatsappUrl } from '../collection.service';
import { BUCKETS, CustomerStatement, bucketOfDays } from '../models/collection.model';

export interface StatementDialogData {
  customerId: number;
  emailEnabled: boolean;
}

/** A store's open invoices by age, its PDFs and the reminders already sent. */
@Component({
  selector: 'app-statement-dialog',
  imports: [CurrencyPipe, DatePipe, MatDialogModule, MatButtonModule, MatIconModule, MatTooltipModule],
  templateUrl: './statement-dialog.html',
  styleUrl: './statement-dialog.scss',
})
export class StatementDialog {
  protected readonly data = inject<StatementDialogData>(MAT_DIALOG_DATA);
  protected readonly ref = inject(MatDialogRef<StatementDialog>);
  private readonly collections = inject(CollectionService);
  private readonly billing = inject(BillingService);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly buckets = BUCKETS;
  protected readonly ago = ago;
  protected readonly st = signal<CustomerStatement | null>(null);
  protected readonly sending = signal<'WHATSAPP' | 'EMAIL' | null>(null);
  protected readonly downloading = signal(false);
  protected changed = false;

  protected readonly overdue = computed(() => {
    const b = this.st()?.customer.buckets;
    return b ? b.total - b.current : 0;
  });

  constructor() {
    this.load();
  }

  protected color(days: number): string {
    return BUCKETS.find((b) => b.key === bucketOfDays(days))!.color;
  }

  protected pct(value: number): number {
    const total = this.st()?.customer.buckets.total ?? 0;
    return total ? (value / total) * 100 : 0;
  }

  protected pdf(invoiceId: number, number: string): void {
    this.billing.pdf(invoiceId).subscribe((b) => saveBlob(b, `Factura-${number}.pdf`));
  }

  protected downloadAll(): void {
    const s = this.st();
    if (!s) return;
    this.downloading.set(true);
    let left = s.invoices.length;
    for (const i of s.invoices) {
      this.billing.pdf(i.invoiceId).subscribe({
        next: (b) => saveBlob(b, `Factura-${i.invoiceNumber}.pdf`),
        complete: () => --left === 0 && this.downloading.set(false),
        error: () => --left === 0 && this.downloading.set(false),
      });
    }
  }

  protected whatsapp(): void {
    this.sending.set('WHATSAPP');
    this.collections.whatsapp(this.data.customerId).subscribe({
      next: (w) => {
        this.sending.set(null);
        this.changed = true;
        if (!openWhatsapp(w.phone, w.text)) {
          this.snackBar
            .open('Tu navegador bloqueó la ventana.', 'Abrir WhatsApp', { duration: 10000 })
            .onAction()
            .subscribe(() => window.open(whatsappUrl(w.phone, w.text), '_blank'));
        }
        this.load();
      },
      error: (err) => this.fail(err),
    });
  }

  protected email(): void {
    this.sending.set('EMAIL');
    this.collections.email(this.data.customerId).subscribe({
      next: (r) => {
        this.sending.set(null);
        this.changed = true;
        this.snackBar.open(`Estado de cuenta enviado a ${r.recipient}`, 'Cerrar', { duration: 3500 });
        this.load();
      },
      error: (err) => this.fail(err),
    });
  }

  private fail(err: { error?: { message?: string } }): void {
    this.sending.set(null);
    this.snackBar.open(err.error?.message ?? 'No se pudo enviar el recordatorio', 'Cerrar', { duration: 5000 });
  }

  private load(): void {
    this.collections.statement(this.data.customerId).subscribe((s) => this.st.set(s));
  }
}
