import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatTableModule } from '@angular/material/table';
import { orderStatusLabel, orderStatusTone } from '../../dashboard/status-ui';
import { Order } from '../../orders/models/order.model';
import { PortalService } from '../portal.service';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { TableSkeleton } from '../../../shared/ui/skeleton/table-skeleton';
import { StatusChip } from '../../../shared/ui/status-chip/status-chip';

@Component({
  selector: 'app-my-orders',
  imports: [RouterLink, MatButtonModule, CurrencyPipe, DatePipe, MatTableModule, MatPaginatorModule, MatIconModule, EmptyState, TableSkeleton, StatusChip],
  templateUrl: './my-orders.html',
  styleUrl: './my-orders.scss',
})
export class MyOrders {
  private readonly portalService = inject(PortalService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly router = inject(Router);
  protected readonly statusLabel = orderStatusLabel;
  protected readonly statusTone = orderStatusTone;

  protected readonly displayedColumns = ['orderNumber', 'status', 'totalAmount', 'createdAt', 'actions'];
  protected readonly cancelling = signal<number | null>(null);
  protected readonly orders = signal<Order[]>([]);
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

  protected goCatalog(): void {
    void this.router.navigateByUrl('/app/portal/catalog');
  }

  protected cancel(order: Order): void {
    if (!confirm(`¿Cancelar el pedido ${order.orderNumber}? Tu vendedor aún no lo ha confirmado.`)) return;
    this.cancelling.set(order.id);
    this.portalService.cancelOrder(order.id).subscribe({
      next: () => {
        this.cancelling.set(null);
        this.snackBar.open(`Pedido ${order.orderNumber} cancelado`);
        this.load();
      },
      error: (err) => {
        this.cancelling.set(null);
        this.snackBar.open(err.error?.message ?? 'No se pudo cancelar el pedido.');
        this.load();
      },
    });
  }

  private load(): void {
    this.loading.set(true);
    this.portalService.orders(this.pageIndex(), this.pageSize()).subscribe({
      next: (page) => {
        this.orders.set(page.content);
        this.totalElements.set(page.totalElements);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
