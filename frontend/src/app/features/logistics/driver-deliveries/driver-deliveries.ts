import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router, RouterLink } from '@angular/router';
import { Order } from '../../orders/models/order.model';
import { OrderDetailDialog } from '../../orders/order-detail-dialog/order-detail-dialog';
import { OrderTransitionDialog } from '../../orders/order-transition-dialog/order-transition-dialog';
import { OrdersService } from '../../orders/orders.service';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { DeliverDialog } from '../deliver-dialog/deliver-dialog';
import { DeliveryService } from '../delivery.service';
import { DeliveryResult, DeliveryStop, OpenCash } from '../models/delivery.model';

/**
 * The driver's route as a list of stops: where to go, how much to collect,
 * one tap to call or navigate, and "Entregar" to collect + leave proof.
 */
@Component({
  selector: 'app-driver-deliveries',
  imports: [CurrencyPipe, MatButtonModule, MatIconModule, MatTooltipModule, RouterLink, EmptyState],
  templateUrl: './driver-deliveries.html',
  styleUrl: './driver-deliveries.scss',
})
export class DriverDeliveries {
  private readonly deliveries = inject(DeliveryService);
  private readonly ordersService = inject(OrdersService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly router = inject(Router);

  protected readonly stops = signal<DeliveryStop[]>([]);
  protected readonly cash = signal<OpenCash | null>(null);
  protected readonly loading = signal(true);

  protected readonly toCollect = computed(() => this.stops().reduce((s, x) => s + x.balance, 0));

  constructor() {
    this.refresh();
  }

  protected mapsUrl(s: DeliveryStop): string {
    const dest = s.latitude != null && s.longitude != null ? `${s.latitude},${s.longitude}` : encodeURIComponent(s.address ?? s.customerName);
    return `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=driving`;
  }

  protected wazeUrl(s: DeliveryStop): string {
    return s.latitude != null && s.longitude != null
      ? `https://waze.com/ul?ll=${s.latitude},${s.longitude}&navigate=yes`
      : `https://waze.com/ul?q=${encodeURIComponent(s.address ?? s.customerName)}&navigate=yes`;
  }

  protected goCash(): void {
    void this.router.navigateByUrl('/app/logistics/cash');
  }

  protected deliver(stop: DeliveryStop): void {
    this.dialog
      .open(DeliverDialog, {
        width: '560px',
        maxWidth: 'calc(100vw - 16px)',
        maxHeight: 'calc(100dvh - 16px)',
        panelClass: 'sv-dialog',
        autoFocus: false,
        data: { stop },
      })
      .afterClosed()
      .subscribe((r: DeliveryResult | null | undefined) => {
        if (r) this.refresh();
      });
  }

  protected viewDetail(stop: DeliveryStop): void {
    this.ordersService.getById(stop.orderId).subscribe((full) => {
      this.dialog.open(OrderDetailDialog, { width: '560px', maxWidth: 'calc(100vw - 16px)', data: { order: full } });
    });
  }

  protected reportIncident(stop: DeliveryStop): void {
    this.ordersService.getById(stop.orderId).subscribe((order: Order) => {
      this.dialog
        .open(OrderTransitionDialog, {
          width: '420px',
          maxWidth: 'calc(100vw - 16px)',
          data: { order, targetStatus: 'NOVEDAD', title: 'Reportar novedad', confirmLabel: 'Reportar novedad' },
        })
        .afterClosed()
        .subscribe((updated) => {
          if (updated) {
            this.refresh();
            this.snackBar.open('Novedad reportada', 'Cerrar', { duration: 3000 });
          }
        });
    });
  }

  private refresh(): void {
    this.loading.set(true);
    this.deliveries.myStops().subscribe({
      next: (s) => {
        this.stops.set(s);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
    this.deliveries.openCash().subscribe({ next: (c) => this.cash.set(c), error: () => undefined });
  }
}
