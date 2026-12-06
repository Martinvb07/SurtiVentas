import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { SV_DATEPICKER } from '../../../shared/ui/datepicker/datepicker-header.directive';
import { CatalogService } from '../catalog.service';
import { daysUntil, expiryLabel, expiryTone, toIsoDate } from '../lot-utils';
import { Product, ProductBatch } from '../models/product.model';

export interface LotsDialogData {
  product: Product;
  canManage: boolean;
}

/**
 * Lots of a batch-tracked product: what is left of each lot and when it
 * expires (sales take from the one that expires first), entering a new lot
 * into stock, and writing off what is left of an expired or damaged lot.
 * Closes with `true` when stock changed.
 */
@Component({
  selector: 'app-lots-dialog',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    MatTooltipModule,
    ...SV_DATEPICKER,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lots-dialog.html',
})
export class LotsDialog {
  protected readonly data = inject<LotsDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<LotsDialog, boolean>);
  private readonly catalog = inject(CatalogService);
  private readonly snack = inject(MatSnackBar);
  private readonly fb = inject(FormBuilder);

  protected readonly lots = signal<ProductBatch[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly adding = signal(false);
  protected readonly stock = signal(this.data.product.stock);
  private changed = false;

  protected readonly minDate = new Date();
  protected readonly form = this.fb.group({
    batchNumber: ['', [Validators.required, Validators.maxLength(60)]],
    quantity: [null as number | null, [Validators.required, Validators.min(1)]],
    expirationDate: [null as Date | null, Validators.required],
  });

  protected readonly active = computed(() => this.lots().filter((l) => l.quantity > 0));
  protected readonly finished = computed(() => this.lots().filter((l) => l.quantity <= 0));
  protected readonly inLots = computed(() => this.active().reduce((s, l) => s + l.quantity, 0));
  protected readonly untracked = computed(() => Math.max(this.stock() - this.inLots(), 0));
  /** The lot the next sale will take from (first to expire that is still in date). */
  protected readonly nextOut = computed(() => this.active().find((l) => daysUntil(l.expirationDate) >= 0)?.id ?? null);

  protected readonly days = daysUntil;
  protected readonly tone = expiryTone;
  protected readonly label = expiryLabel;

  constructor() {
    this.load();
  }

  protected close(): void {
    this.ref.close(this.changed);
  }

  protected startAdding(): void {
    this.form.reset();
    this.adding.set(true);
  }

  protected addLot(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.catalog
      .addBatch(this.data.product.id, {
        batchNumber: v.batchNumber!.trim(),
        quantity: v.quantity!,
        expirationDate: toIsoDate(v.expirationDate!),
      })
      .subscribe({
        next: (lot) => {
          this.saving.set(false);
          this.adding.set(false);
          this.changed = true;
          this.stock.update((s) => s + v.quantity!);
          this.snack.open(`Lote ${lot.batchNumber} ingresado: +${v.quantity} al inventario`, 'Cerrar', { duration: 3500 });
          this.load();
        },
        error: (e) => {
          this.saving.set(false);
          this.snack.open(e.error?.message ?? 'No se pudo ingresar el lote', 'Cerrar', { duration: 4500 });
        },
      });
  }

  protected writeOff(lot: ProductBatch): void {
    const expired = daysUntil(lot.expirationDate) < 0;
    const why = expired ? 'vencido' : 'dañado o fuera de uso';
    if (!confirm(`¿Dar de baja las ${lot.quantity} unidades que quedan del lote ${lot.batchNumber} (${why})? Salen del inventario.`)) {
      return;
    }
    this.catalog.writeOffBatch(this.data.product.id, lot.id).subscribe({
      next: () => {
        this.changed = true;
        this.stock.update((s) => Math.max(s - lot.quantity, 0));
        this.snack.open(`Lote ${lot.batchNumber} dado de baja`, 'Cerrar', { duration: 3500 });
        this.load();
      },
      error: (e) => this.snack.open(e.error?.message ?? 'No se pudo dar de baja', 'Cerrar', { duration: 4500 }),
    });
  }

  protected used(lot: ProductBatch): number {
    return lot.receivedQuantity > 0 ? Math.min(100, (lot.quantity / lot.receivedQuantity) * 100) : 100;
  }

  private load(): void {
    this.loading.set(true);
    this.catalog.getBatches(this.data.product.id).subscribe({
      next: (lots) => {
        this.lots.set(lots);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
