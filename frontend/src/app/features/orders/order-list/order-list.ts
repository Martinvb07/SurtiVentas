import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { statusDef } from '../../../shared/ui/status-chip/status-chip';
import { AuthService } from '../../../core/auth/auth.service';
import { Role } from '../../../core/auth/models/role.enum';
import { OrdersService } from '../orders.service';
import { Order, OrderStatus } from '../models/order.model';
import { OrderDetailDialog } from '../order-detail-dialog/order-detail-dialog';
import {
  ConfirmStoreOrder,
  ConfirmStoreOrderData,
  ConfirmStoreOrderResult,
} from '../confirm-store-order/confirm-store-order';
import { MatTooltipModule } from '@angular/material/tooltip';
import { OrderForm, OrderFormResult } from '../order-form/order-form';
import { OrderTransitionDialog } from '../order-transition-dialog/order-transition-dialog';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { TableSkeleton } from '../../../shared/ui/skeleton/table-skeleton';
import { StatusChip } from '../../../shared/ui/status-chip/status-chip';
import { persistedSignal } from '../../../shared/ui/persisted/persisted-signal';
import { handleListQuery } from '../../../shared/ui/command-palette/list-query';

import { Observable, map } from 'rxjs';
import { ExportMenu } from '../../../shared/export/export-menu';
import { ExportRequest } from '../../../shared/export/export.service';

@Component({
  selector: 'app-order-list',
  imports: [
    ExportMenu,
    CurrencyPipe,
    DatePipe,
    MatTableModule,
    MatPaginatorModule,
    MatFormFieldModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatTooltipModule,
    EmptyState,
    TableSkeleton,
    StatusChip,
  ],
  templateUrl: './order-list.html',
  styleUrl: './order-list.scss',
})
export class OrderList {
  /** "Exportar": every order matching the current filter, not just this page. */
  protected readonly exportSource = (): Observable<ExportRequest> => {
    const status = this.status();
    return this.ordersService.search({ page: 0, size: 2000, status }).pipe(
      map((page) => ({
        title: 'Pedidos',
        subtitle: status ? `Estado: ${statusDef('order', status).label}` : 'Todos los estados',
        columns: [
          { label: 'Pedido' },
          { label: 'Cliente' },
          { label: 'Vendedor' },
          { label: 'Origen' },
          { label: 'Estado' },
          { label: 'Creado', type: 'date' as const },
          { label: 'Total', type: 'money' as const },
        ],
        rows: page.content.map((o) => [
          o.orderNumber,
          o.customerName,
          o.sellerName ?? '',
          o.origin === 'PORTAL' ? 'Catálogo' : 'Visita',
          statusDef('order', o.status).label,
          o.createdAt,
          o.totalAmount,
        ]),
        totals: ['Total', `${page.content.length} pedidos`, '', '', '', '', page.content.reduce((s, o) => s + o.totalAmount, 0)],
      })),
    );
  };

  private readonly ordersService = inject(OrdersService);
  private readonly authService = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly displayedColumns = ['orderNumber', 'customerName', 'status', 'totalAmount', 'createdAt', 'actions'];

  protected readonly statusOptions: OrderStatus[] = [
    'POR_CONFIRMAR', 'CREADO', 'PENDIENTE_APROBACION', 'APROBADO', 'EN_ALISTAMIENTO', 'ALISTADO',
    'ASIGNADO_RUTA', 'ENTREGADO', 'NOVEDAD', 'FACTURADO', 'PAGADO', 'CARTERA_PENDIENTE', 'CANCELADO',
  ];

  protected readonly status = persistedSignal<OrderStatus | null>('orders.status', null);
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = persistedSignal('orders.pageSize', 20);

  protected readonly orders = signal<Order[]>([]);
  protected readonly totalElements = signal(0);
  protected readonly loading = signal(false);

  /** Catalog orders from this salesperson's stores waiting for them to confirm. */
  protected readonly toConfirm = signal(0);
  private readonly me = computed(() => this.authService.currentUser());

  /** The store's salesperson (or the admin) reviews and confirms catalog orders. */
  protected canConfirm(o: Order): boolean {
    const u = this.me();
    return o.status === 'POR_CONFIRMAR' && !!u && (u.role === Role.ADMINISTRADOR || u.id === o.sellerId);
  }

  protected readonly canCreate = computed(() => {
    const role = this.authService.currentUser()?.role;
    return role === Role.ADMINISTRADOR || role === Role.VENDEDOR;
  });

  constructor() {
    handleListQuery({
      create: (params) => this.canCreate() && this.openCreateDialog(Number(params.get('tienda')) || undefined),
    });

    effect(() => {
      const params = { page: this.pageIndex(), size: this.pageSize(), status: this.status() };
      this.loading.set(true);
      this.ordersService.search(params).subscribe({
        next: (page) => {
          this.orders.set(page.content);
          this.totalElements.set(page.totalElements);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
    });
    this.countToConfirm();
  }

  private countToConfirm(): void {
    const u = this.me();
    if (!u || (u.role !== Role.VENDEDOR && u.role !== Role.ADMINISTRADOR)) return;
    this.ordersService
      .search({ status: 'POR_CONFIRMAR', sellerId: u.role === Role.VENDEDOR ? u.id : null, size: 1 })
      .subscribe({ next: (p) => this.toConfirm.set(p.totalElements), error: () => undefined });
  }

  protected showToConfirm(): void {
    this.onStatusChange('POR_CONFIRMAR');
  }

  protected review(order: Order): void {
    this.ordersService.getById(order.id).subscribe((full) => {
      this.dialog
        .open<ConfirmStoreOrder, ConfirmStoreOrderData, ConfirmStoreOrderResult>(ConfirmStoreOrder, {
          width: '640px',
          maxWidth: 'calc(100vw - 24px)',
          panelClass: 'sv-dialog',
          data: { order: full },
          autoFocus: false,
        })
        .afterClosed()
        .subscribe((result) => {
          if (!result) return;
          this.refresh();
          this.countToConfirm();
          this.snackBar.open(
            result === 'confirmed'
              ? `Pedido ${full.orderNumber} confirmado y enviado a facturación`
              : `Pedido ${full.orderNumber} rechazado`,
          );
        });
    });
  }

  protected readonly statusLabel = (s: OrderStatus) => statusDef('order', s).label;

  protected onPage(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
  }

  protected onStatusChange(value: OrderStatus | null): void {
    this.status.set(value);
    this.pageIndex.set(0);
  }

  protected openCreateDialog(customerId?: number): void {
    const ref = this.dialog.open(OrderForm, { width: '720px', maxWidth: '720px', data: { customerId } });
    ref.afterClosed().subscribe((result: OrderFormResult | undefined) => {
      if (!result) {
        return;
      }
      if (result.queued) {
        this.snackBar.open('Sin conexión: el pedido se guardó y se enviará al reconectar', 'Cerrar', { duration: 5000 });
      } else {
        this.refresh();
        this.snackBar.open('Pedido creado', 'Cerrar', { duration: 3000 });
      }
    });
  }

  protected viewDetail(order: Order): void {
    if (this.canConfirm(order)) {
      this.review(order);
      return;
    }
    this.ordersService.getById(order.id).subscribe((full) => {
      this.dialog.open(OrderDetailDialog, { width: '560px', maxWidth: 'calc(100vw - 16px)', data: { order: full } });
    });
  }

  protected cancel(order: Order): void {
    this.openTransitionDialog(order, 'CANCELADO', 'Cancelar pedido', 'Cancelar pedido');
  }

  private openTransitionDialog(order: Order, targetStatus: OrderStatus, title: string, confirmLabel: string): void {
    const ref = this.dialog.open(OrderTransitionDialog, {
      width: '420px',
      data: { order, targetStatus, title, confirmLabel },
    });
    ref.afterClosed().subscribe((updated) => {
      if (updated) {
        this.refresh();
        this.snackBar.open('Pedido actualizado', 'Cerrar', { duration: 3000 });
      }
    });
  }

  private refresh(): void {
    this.ordersService
      .search({ page: this.pageIndex(), size: this.pageSize(), status: this.status() })
      .subscribe((page) => {
        this.orders.set(page.content);
        this.totalElements.set(page.totalElements);
      });
  }
}
