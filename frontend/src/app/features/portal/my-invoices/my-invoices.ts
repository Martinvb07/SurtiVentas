import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { saveBlob } from '../../../shared/export/export.service';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatTableModule } from '@angular/material/table';
import { Invoice, InvoiceStatus } from '../../billing/models/invoice.model';
import { PortalService } from '../portal.service';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { TableSkeleton } from '../../../shared/ui/skeleton/table-skeleton';
import { StatusChip } from '../../../shared/ui/status-chip/status-chip';

@Component({
  selector: 'app-my-invoices',
  imports: [MatButtonModule, MatTooltipModule, CurrencyPipe, DatePipe, MatTableModule, MatPaginatorModule, MatIconModule, EmptyState, TableSkeleton, StatusChip],
  templateUrl: './my-invoices.html',
  styleUrl: './my-invoices.scss',
})
export class MyInvoices {
  private readonly portalService = inject(PortalService);

  protected readonly displayedColumns = ['invoiceNumber', 'totalAmount', 'balance', 'dueDate', 'status', 'pdf'];
  protected readonly invoices = signal<Invoice[]>([]);
  protected readonly totalElements = signal(0);
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(20);
  protected readonly loading = signal(false);

  constructor() {
    this.load();
  }

  protected onPage(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
    this.load();
  }

  protected pdf(i: Invoice): void {
    this.portalService.invoicePdf(i.id).subscribe((b) => saveBlob(b, `Factura-${i.invoiceNumber}.pdf`));
  }

  protected statusLabel(status: InvoiceStatus): string {
    return { PENDIENTE: 'Pendiente', PARCIAL: 'Parcial', PAGADA: 'Pagada' }[status];
  }

  protected statusTone(invoice: Invoice): 'success' | 'warning' | 'danger' {
    if (invoice.overdue) return 'danger';
    if (invoice.status === 'PAGADA') return 'success';
    return 'warning';
  }

  private load(): void {
    this.loading.set(true);
    this.portalService.invoices(this.pageIndex(), this.pageSize()).subscribe({
      next: (page) => {
        this.invoices.set(page.content);
        this.totalElements.set(page.totalElements);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
