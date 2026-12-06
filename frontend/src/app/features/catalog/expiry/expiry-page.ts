import { CurrencyPipe, DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Observable, of } from 'rxjs';
import { ExportMenu } from '../../../shared/export/export-menu';
import { ExportRequest } from '../../../shared/export/export.service';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { persistedSignal } from '../../../shared/ui/persisted/persisted-signal';
import { CatalogService } from '../catalog.service';
import { expiryLabel, expiryTone } from '../lot-utils';
import { LotsDialog } from '../lots-dialog/lots-dialog';
import { ExpiringBatch } from '../models/product.model';

/**
 * Vencimientos: lots that already expired (to write off) and lots expiring
 * soon (to sell first or promote), with what they are worth.
 */
@Component({
  selector: 'app-expiry-page',
  imports: [CurrencyPipe, DatePipe, NgTemplateOutlet, MatButtonModule, MatIconModule, MatProgressBarModule, MatTooltipModule, ExportMenu, EmptyState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './expiry-page.html',
})
export class ExpiryPage {
  private readonly catalog = inject(CatalogService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);

  protected readonly windows = [15, 30, 60, 90];
  protected readonly days = persistedSignal('expiry.days', 30);
  protected readonly lots = signal<ExpiringBatch[]>([]);
  protected readonly loading = signal(true);

  protected readonly expired = computed(() => this.lots().filter((l) => l.daysLeft < 0));
  protected readonly upcoming = computed(() => this.lots().filter((l) => l.daysLeft >= 0));
  protected readonly expiredValue = computed(() => this.expired().reduce((s, l) => s + l.value, 0));
  protected readonly upcomingValue = computed(() => this.upcoming().reduce((s, l) => s + l.value, 0));
  protected readonly week = computed(() => this.upcoming().filter((l) => l.daysLeft <= 7));
  protected readonly units = (list: ExpiringBatch[]) => list.reduce((s, l) => s + l.quantity, 0);

  protected readonly tone = expiryTone;
  protected readonly label = expiryLabel;

  protected readonly exportSource = (): Observable<ExportRequest> =>
    of({
      title: 'Lotes vencidos y por vencer',
      subtitle: `Próximos ${this.days()} días`,
      columns: [
        { label: 'Producto' },
        { label: 'SKU' },
        { label: 'Lote' },
        { label: 'Vence' },
        { label: 'Estado' },
        { label: 'Unidades', type: 'number' as const },
        { label: 'Valor', type: 'money' as const },
      ],
      rows: this.lots().map((l) => [
        l.productName,
        l.sku,
        l.batchNumber,
        l.expirationDate,
        expiryLabel(l.daysLeft),
        l.quantity,
        l.value,
      ]),
      totals: ['Total', '', `${this.lots().length} lotes`, '', '', this.units(this.lots()), this.expiredValue() + this.upcomingValue()],
    });

  constructor() {
    effect(() => this.load(this.days()));
  }

  protected openLots(lot: ExpiringBatch): void {
    this.catalog.searchProducts({ search: lot.sku, size: 5 }).subscribe((page) => {
      const product = page.content.find((p) => p.id === lot.productId);
      if (!product) return;
      this.dialog
        .open(LotsDialog, { width: '600px', maxWidth: '96vw', data: { product, canManage: true } })
        .afterClosed()
        .subscribe((changed) => changed && this.load(this.days()));
    });
  }

  protected writeOff(lot: ExpiringBatch): void {
    if (!confirm(`¿Dar de baja ${lot.quantity} und de ${lot.productName} (lote ${lot.batchNumber})? Salen del inventario.`)) return;
    this.catalog.writeOffBatch(lot.productId, lot.batchId).subscribe({
      next: () => {
        this.snack.open(`Lote ${lot.batchNumber} dado de baja`, 'Cerrar', { duration: 3500 });
        this.load(this.days());
      },
      error: (e) => this.snack.open(e.error?.message ?? 'No se pudo dar de baja', 'Cerrar', { duration: 4500 }),
    });
  }

  private load(days: number): void {
    this.loading.set(true);
    this.catalog.expiring(days).subscribe({
      next: (lots) => {
        this.lots.set(lots);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
