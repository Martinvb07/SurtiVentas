import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { persistedSignal } from '../../../shared/ui/persisted/persisted-signal';
import { NotificationService } from '../../../core/realtime/notification.service';
import { CashCloseDetailDialog } from '../cash-close/cash-close-detail-dialog';
import { DeliveryService } from '../delivery.service';
import { CashClose, CashCloseStatus } from '../models/delivery.model';

type Filter = CashCloseStatus | 'TODOS';

/** The office's view of the drivers' cash closes: count the money and receive it. */
@Component({
  selector: 'app-cash-closes-admin',
  imports: [CurrencyPipe, DatePipe, MatButtonModule, MatIconModule, EmptyState],
  templateUrl: './cash-closes-admin.html',
  styleUrls: ['../cash-close/cash-close.scss', './cash-closes-admin.scss'],
})
export class CashClosesAdmin {
  private readonly deliveries = inject(DeliveryService);
  private readonly dialog = inject(MatDialog);
  private readonly notifications = inject(NotificationService);

  protected readonly filter = persistedSignal<Filter>('cashCloses.filter', 'PENDIENTE');
  protected readonly closes = signal<CashClose[]>([]);
  protected readonly loading = signal(true);
  protected readonly filters: { value: Filter; label: string }[] = [
    { value: 'PENDIENTE', label: 'Por recibir' },
    { value: 'RECIBIDO', label: 'Recibidos' },
    { value: 'TODOS', label: 'Todos' },
  ];

  protected readonly pendingCash = computed(() =>
    this.closes().filter((c) => c.status === 'PENDIENTE').reduce((s, c) => s + c.declaredCash, 0),
  );
  protected readonly shortfall = computed(() =>
    this.closes().reduce((s, c) => s + (c.difference < 0 ? -c.difference : 0), 0),
  );
  protected readonly collected = computed(() => this.closes().reduce((s, c) => s + c.total, 0));

  private readonly startRing = this.notifications.ring();

  constructor() {
    effect(() => {
      this.filter();
      this.load();
    });
    // A driver closing their cash shows up here without reloading.
    effect(() => {
      if (this.notifications.ring() !== this.startRing && this.notifications.notifications()[0]?.type === 'CIERRE_CAJA') {
        this.load();
      }
    });
  }

  protected open(c: CashClose): void {
    this.dialog
      .open(CashCloseDetailDialog, {
        width: '600px',
        maxWidth: 'calc(100vw - 16px)',
        panelClass: 'sv-dialog',
        autoFocus: false,
        data: { id: c.id, canReceive: true },
      })
      .afterClosed()
      .subscribe((changed) => {
        if (changed) this.load();
      });
  }

  private load(): void {
    const f = this.filter();
    this.loading.set(true);
    this.deliveries.closes({ status: f === 'TODOS' ? null : f }).subscribe({
      next: (c) => {
        this.closes.set(c);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
