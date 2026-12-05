import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { DeliveryService } from '../../logistics/delivery.service';
import { DeliveryProof } from '../../logistics/models/delivery.model';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatTableModule } from '@angular/material/table';
import { OrdersService } from '../orders.service';
import { Order, OrderHistoryEntry } from '../models/order.model';
import { StatusChip, statusDef } from '../../../shared/ui/status-chip/status-chip';

export interface OrderDetailDialogData {
  order: Order;
}

@Component({
  selector: 'app-order-detail-dialog',
  imports: [CurrencyPipe, DatePipe, MatDialogModule, MatTableModule, MatButtonModule, MatIconModule, StatusChip],
  templateUrl: './order-detail-dialog.html',
  styleUrl: './order-detail-dialog.scss',
})
export class OrderDetailDialog {
  protected readonly statusName = (s: string | null) => (s ? statusDef('order', s).label : 'Inicio');

  protected readonly data = inject<OrderDetailDialogData>(MAT_DIALOG_DATA);
  private readonly ordersService = inject(OrdersService);

  protected readonly displayedColumns = ['productName', 'quantity', 'unitPrice', 'subtotal'];
  protected readonly history = signal<OrderHistoryEntry[]>([]);

  private readonly deliveries = inject(DeliveryService);
  protected readonly proof = signal<DeliveryProof | null>(null);
  protected readonly photoUrl = signal<string | null>(null);
  protected readonly signatureUrl = signal<string | null>(null);

  constructor() {
    this.ordersService.getHistory(this.data.order.id).subscribe((history) => this.history.set(history));

    const delivered = ['ENTREGADO', 'PAGADO', 'CARTERA_PENDIENTE'].includes(this.data.order.status);
    if (delivered) {
      const urls: string[] = [];
      inject(DestroyRef).onDestroy(() => urls.forEach((u) => URL.revokeObjectURL(u)));
      const id = this.data.order.id;
      this.deliveries.proof(id).subscribe({
        next: (p) => {
          this.proof.set(p);
          if (p.hasPhoto) {
            this.deliveries.proofImage(id, 'photo').subscribe((b) => {
              const u = URL.createObjectURL(b);
              urls.push(u);
              this.photoUrl.set(u);
            });
          }
          if (p.hasSignature) {
            this.deliveries.proofImage(id, 'signature').subscribe((b) => {
              const u = URL.createObjectURL(b);
              urls.push(u);
              this.signatureUrl.set(u);
            });
          }
        },
        error: () => undefined, // delivered before proofs existed
      });
    }
  }

  protected mapUrl(p: DeliveryProof): string {
    return `https://www.google.com/maps/search/?api=1&query=${p.latitude},${p.longitude}`;
  }
}
