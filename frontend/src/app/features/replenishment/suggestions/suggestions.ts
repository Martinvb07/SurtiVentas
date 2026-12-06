import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { PurchaseOrdersService } from '../../purchase-orders/purchase-orders.service';
import { ReplenishmentService } from '../replenishment.service';
import { ReplenishmentItem, SupplierReplenishment } from '../models/replenishment.model';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { TableSkeleton } from '../../../shared/ui/skeleton/table-skeleton';

@Component({
  selector: 'app-suggestions',
  imports: [CurrencyPipe, FormsModule, MatButtonModule, MatIconModule, MatProgressSpinnerModule, EmptyState, TableSkeleton],
  templateUrl: './suggestions.html',
  styleUrl: './suggestions.scss',
})
export class SuggestionsPage {
  private readonly replenishmentService = inject(ReplenishmentService);
  private readonly purchaseOrdersService = inject(PurchaseOrdersService);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly groups = signal<SupplierReplenishment[]>([]);
  protected readonly loading = signal(true);
  protected readonly generating = signal<number | null>(null);
  protected readonly withSupplier = computed(() => this.groups().filter((g) => g.supplierId != null));

  constructor() {
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.replenishmentService.getSuggestions().subscribe({
      next: (groups) => {
        this.groups.set(groups);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected lineSubtotal(item: ReplenishmentItem): number {
    return (item.unitCost ?? 0) * (item.suggestedQty || 0);
  }

  protected groupTotal(group: SupplierReplenishment): number {
    return group.items.reduce((sum, item) => sum + this.lineSubtotal(item), 0);
  }

  /** One draft purchase order per supplier, with the quantities as edited here. */
  protected async generateAll(): Promise<void> {
    const groups = this.withSupplier();
    let created = 0;
    for (const group of groups) {
      if (await this.generate(group, true)) created++;
    }
    if (created) {
      this.snackBar.open(`${created} órdenes de compra creadas en borrador: revísalas y envíalas`, 'Cerrar', { duration: 5000 });
    }
  }

  /** Turns a supplier's suggestions into a draft purchase order. */
  protected generate(group: SupplierReplenishment, quiet = false): Promise<boolean> {
    return new Promise((resolve) => this.generateOne(group, quiet, resolve));
  }

  private generateOne(group: SupplierReplenishment, quiet: boolean, done: (ok: boolean) => void): void {
    if (group.supplierId == null) {
      done(false);
      return;
    }
    this.generating.set(group.supplierId);
    this.purchaseOrdersService
      .create({
        supplierId: group.supplierId,
        expectedDate: null,
        lines: group.items.map((item) => ({
          productId: item.productId,
          quantity: item.suggestedQty,
          unitCost: item.unitCost ?? 0,
        })),
      })
      .subscribe({
        next: () => {
          this.generating.set(null);
          this.groups.update((groups) => groups.filter((g) => g.supplierId !== group.supplierId));
          if (!quiet) {
            this.snackBar.open(`Orden de compra creada para ${group.supplierName} (borrador)`, 'Cerrar', { duration: 4000 });
          }
          done(true);
        },
        error: (err) => {
          this.generating.set(null);
          this.snackBar.open(err?.error?.message ?? 'No se pudo crear la orden de compra', 'Cerrar', { duration: 5000 });
          done(false);
        },
      });
  }
}
