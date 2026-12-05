import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { SV_DATEPICKER } from '../../../shared/ui/datepicker/datepicker-header.directive';
import { Product } from '../../catalog/models/product.model';
import { Promotion, PromotionRequest, PromotionType } from '../pricing.model';
import { PricingService } from '../pricing.service';

export interface PromotionDialogData {
  promotion: Promotion | null;
  products: Product[];
}

function toIso(d: Date | null): string | null {
  if (!d) return null;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function fromIso(s: string | null): Date | null {
  if (!s) return null;
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Create / edit a volume discount or a combo. */
@Component({
  selector: 'app-promotion-dialog',
  imports: [
    CurrencyPipe,
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatIconModule,
    ...SV_DATEPICKER,
  ],
  templateUrl: './promotion-dialog.html',
  styleUrl: './promotion-dialog.scss',
})
export class PromotionDialog {
  protected readonly data = inject<PromotionDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<PromotionDialog, Promotion>);
  private readonly pricing = inject(PricingService);
  private readonly fb = inject(FormBuilder);

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly p = this.data.promotion;

  protected readonly form = this.fb.group({
    type: [(this.p?.type ?? 'VOLUMEN') as PromotionType, Validators.required],
    name: [this.p?.name ?? '', [Validators.required, Validators.maxLength(120)]],
    productId: [this.p?.productId ?? (null as number | null)],
    minQuantity: [this.p?.minQuantity ?? (12 as number | null)],
    discountPercent: [this.p?.discountPercent ?? (10 as number | null)],
    comboPrice: [this.p?.comboPrice ?? (null as number | null)],
    startsOn: [fromIso(this.p?.startsOn ?? null)],
    endsOn: [fromIso(this.p?.endsOn ?? null)],
    items: this.fb.array(
      (this.p?.items.length ? this.p.items : [null, null]).map((i) =>
        this.item(i?.productId ?? null, i?.quantity ?? 1),
      ),
    ),
  });

  private readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  protected readonly type = computed(() => this.value().type);

  protected get items(): FormArray {
    return this.form.controls.items;
  }

  private price(id: number | null | undefined): number {
    return this.data.products.find((p) => p.id === id)?.price ?? 0;
  }

  /** VOLUMEN preview: price per unit with the discount. */
  protected readonly volumePreview = computed(() => {
    const v = this.value();
    const list = this.price(v.productId);
    const pct = Number(v.discountPercent) || 0;
    return list ? { list, net: Math.round((list * (100 - pct)) / 100) } : null;
  });

  /** COMBO preview: normal price of the set vs the combo price. */
  protected readonly comboPreview = computed(() => {
    const v = this.value();
    const normal = (v.items ?? []).reduce((s, i) => s + this.price(i?.productId) * (Number(i?.quantity) || 0), 0);
    const combo = Number(v.comboPrice) || 0;
    return { normal, combo, saving: normal - combo, pct: normal ? Math.round(((normal - combo) / normal) * 100) : 0 };
  });

  private item(productId: number | null, quantity: number) {
    return this.fb.group({
      productId: [productId, Validators.required],
      quantity: [quantity, [Validators.required, Validators.min(1)]],
    });
  }

  protected addItem(): void {
    this.items.push(this.item(null, 1));
  }

  protected removeItem(i: number): void {
    if (this.items.length > 2) this.items.removeAt(i);
  }

  protected save(): void {
    const v = this.form.getRawValue();
    if (!v.name?.trim()) {
      this.form.controls.name.markAsTouched();
      return;
    }
    const request: PromotionRequest = {
      name: v.name.trim(),
      type: v.type!,
      startsOn: toIso(v.startsOn),
      endsOn: toIso(v.endsOn),
    };
    if (v.type === 'VOLUMEN') {
      Object.assign(request, { productId: v.productId, minQuantity: v.minQuantity, discountPercent: v.discountPercent });
    } else {
      Object.assign(request, {
        comboPrice: v.comboPrice,
        items: (v.items ?? []).filter((i) => i.productId).map((i) => ({ productId: i.productId!, quantity: i.quantity! })),
      });
    }
    this.saving.set(true);
    this.error.set(null);
    const call = this.p ? this.pricing.updatePromotion(this.p.id, request) : this.pricing.createPromotion(request);
    call.subscribe({
      next: (saved) => this.ref.close(saved),
      error: (err) => {
        this.saving.set(false);
        this.error.set(err.error?.message ?? 'No se pudo guardar la promoción');
      },
    });
  }
}
