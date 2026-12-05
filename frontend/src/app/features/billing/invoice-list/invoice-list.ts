import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, effect, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { RouterLink } from '@angular/router';
import { BillingService } from '../billing.service';
import { InvoicePrintService } from '../invoice-print.service';
import { InvoiceDetailDialog } from '../invoice-detail-dialog/invoice-detail-dialog';
import { Invoice, InvoiceStatus } from '../models/invoice.model';
import { RegisterPaymentDialog } from '../register-payment-dialog/register-payment-dialog';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { TableSkeleton } from '../../../shared/ui/skeleton/table-skeleton';
import { StatusChip } from '../../../shared/ui/status-chip/status-chip';
import { persistedSignal } from '../../../shared/ui/persisted/persisted-signal';

import { Observable, map } from 'rxjs';
import { ExportMenu } from '../../../shared/export/export-menu';
import { ExportRequest, saveBlob } from '../../../shared/export/export.service';
import { statusDef } from '../../../shared/ui/status-chip/status-chip';

@Component({
  selector: 'app-invoice-list',
  imports: [
    ExportMenu,
    RouterLink,
    CurrencyPipe,
    DatePipe,
    MatTableModule,
    MatPaginatorModule,
    MatFormFieldModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    EmptyState,
    TableSkeleton,
    StatusChip,
  ],
  templateUrl: './invoice-list.html',
  styleUrl: './invoice-list.scss',
})
export class InvoiceList {
  /** "Exportar": every invoice matching the current filters. */
  protected readonly exportSource = (): Observable<ExportRequest> => {
    const status = this.status();
    const overdue = this.overdue();
    return this.billingService.search({ page: 0, size: 5000, status, overdue }).pipe(
      map((page) => ({
        title: overdue ? 'Facturas vencidas' : 'Facturas',
        subtitle: status ? `Estado: ${statusDef('invoice', status).label}` : 'Todos los estados',
        columns: [
          { label: 'Factura' },
          { label: 'Pedido' },
          { label: 'Cliente' },
          { label: 'Estado' },
          { label: 'Emitida', type: 'date' as const },
          { label: 'Vence', type: 'date' as const },
          { label: 'Total', type: 'money' as const },
          { label: 'Abonado', type: 'money' as const },
          { label: 'Saldo', type: 'money' as const },
        ],
        rows: page.content.map((i) => [
          i.invoiceNumber,
          i.orderNumber,
          i.customerName,
          i.overdue && i.status !== 'PAGADA' ? 'Vencida' : statusDef('invoice', i.status).label,
          i.issuedAt,
          i.dueDate,
          i.totalAmount,
          i.paidAmount,
          i.balance,
        ]),
        totals: [
          'Total',
          `${page.content.length} facturas`,
          '',
          '',
          '',
          '',
          page.content.reduce((s, i) => s + i.totalAmount, 0),
          page.content.reduce((s, i) => s + i.paidAmount, 0),
          page.content.reduce((s, i) => s + i.balance, 0),
        ],
      })),
    );
  };

  private readonly billingService = inject(BillingService);
  private readonly dialog = inject(MatDialog);
  private readonly printer = inject(InvoicePrintService);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly displayedColumns = [
    'invoiceNumber',
    'customerName',
    'totalAmount',
    'balance',
    'dueDate',
    'status',
    'actions',
  ];

  protected readonly status = persistedSignal<InvoiceStatus | null>('invoices.status', null);
  protected readonly overdue = persistedSignal('invoices.overdue', false);
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = persistedSignal('invoices.pageSize', 20);

  protected readonly invoices = signal<Invoice[]>([]);
  protected readonly totalElements = signal(0);
  protected readonly loading = signal(false);

  constructor() {
    effect(() => {
      const params = {
        page: this.pageIndex(),
        size: this.pageSize(),
        status: this.status(),
        overdue: this.overdue(),
      };
      this.loading.set(true);
      this.billingService.search(params).subscribe({
        next: (page) => {
          this.invoices.set(page.content);
          this.totalElements.set(page.totalElements);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
    });
  }

  protected clearFilters(): void {
    this.status.set(null);
    this.overdue.set(false);
    this.pageIndex.set(0);
  }

  protected onPage(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
  }

  protected onStatusChange(value: InvoiceStatus | null): void {
    this.status.set(value);
    this.pageIndex.set(0);
  }

  protected onOverdueChange(value: boolean): void {
    this.overdue.set(value);
    this.pageIndex.set(0);
  }

  protected statusLabel(status: InvoiceStatus): string {
    return { PENDIENTE: 'Pendiente', PARCIAL: 'Parcial', PAGADA: 'Pagada' }[status];
  }

  protected statusTone(invoice: Invoice): 'success' | 'warning' | 'danger' {
    if (invoice.overdue) return 'danger';
    if (invoice.status === 'PAGADA') return 'success';
    return 'warning';
  }

  protected viewDetail(invoice: Invoice): void {
    this.billingService.getById(invoice.id).subscribe((full) => {
      this.dialog
        .open(InvoiceDetailDialog, { width: '560px', maxWidth: 'calc(100vw - 16px)', data: { invoice: full } })
        .afterClosed()
        .subscribe(() => this.refresh());
    });
  }

  protected downloadPdf(invoice: Invoice): void {
    this.billingService.pdf(invoice.id).subscribe({
      next: (blob) => saveBlob(blob, `Factura-${invoice.invoiceNumber}.pdf`),
      error: () => this.snackBar.open('No se pudo generar el PDF', 'Cerrar', { duration: 3000 }),
    });
  }

  protected print(invoice: Invoice): void {
    this.billingService.getById(invoice.id).subscribe((full) => void this.printer.print(full));
  }

  protected registerPayment(invoice: Invoice): void {
    const ref = this.dialog.open(RegisterPaymentDialog, { width: '440px', data: { invoice } });
    ref.afterClosed().subscribe((updated) => {
      if (updated) {
        this.refresh();
        this.snackBar.open('Abono registrado', 'Cerrar', { duration: 3000 });
      }
    });
  }

  private refresh(): void {
    this.billingService
      .search({
        page: this.pageIndex(),
        size: this.pageSize(),
        status: this.status(),
        overdue: this.overdue(),
      })
      .subscribe((page) => {
        this.invoices.set(page.content);
        this.totalElements.set(page.totalElements);
      });
  }
}
