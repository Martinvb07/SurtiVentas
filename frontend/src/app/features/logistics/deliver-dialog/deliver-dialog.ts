import { CurrencyPipe } from '@angular/common';
import { Component, OnDestroy, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { SignaturePad } from '../../../shared/ui/signature-pad/signature-pad';
import { PaymentMethod } from '../../billing/models/invoice.model';
import { DeliveryService } from '../delivery.service';
import { DeliveryResult, DeliveryStop, PAYMENT_LOOK } from '../models/delivery.model';

export interface DeliverDialogData {
  stop: DeliveryStop;
}

type PayChoice = PaymentMethod | 'CREDITO';

interface Gps {
  state: 'buscando' | 'ok' | 'sin';
  lat?: number;
  lng?: number;
  accuracy?: number;
}

/** Shrinks a phone photo (often 4–8 MB) to a ~1280px JPEG before uploading. */
async function compressPhoto(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? file), 'image/jpeg', 0.8));
  } catch {
    return file;
  }
}

/**
 * Closing a stop at the door, thumb-first: how the store paid (cash, Nequi,
 * Daviplata, transfer or on credit), who received it, a photo, a signature and
 * the GPS point — all sent in one go.
 */
@Component({
  selector: 'app-deliver-dialog',
  imports: [CurrencyPipe, FormsModule, MatDialogModule, MatButtonModule, MatIconModule, SignaturePad],
  templateUrl: './deliver-dialog.html',
  styleUrl: './deliver-dialog.scss',
})
export class DeliverDialog implements OnDestroy {
  protected readonly data = inject<DeliverDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<DeliverDialog>);
  private readonly deliveries = inject(DeliveryService);
  private readonly pad = viewChild(SignaturePad);

  protected readonly look = PAYMENT_LOOK;
  protected readonly choices: PayChoice[] = ['EFECTIVO', 'NEQUI', 'DAVIPLATA', 'TRANSFERENCIA', 'CREDITO'];

  protected readonly pay = signal<PayChoice>('EFECTIVO');
  protected readonly partial = signal(false);
  protected amount = this.data.stop.balance;
  protected tendered: number | null = null;
  protected reference = '';
  protected receiver = this.data.stop.ownerName ?? '';
  protected note = '';

  protected readonly photo = signal<Blob | null>(null);
  protected readonly photoUrl = signal<string | null>(null);
  protected readonly signed = signal(false);
  protected readonly gps = signal<Gps>({ state: 'buscando' });

  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly done = signal<DeliveryResult | null>(null);

  protected readonly isCredit = computed(() => this.pay() === 'CREDITO');
  protected readonly isDigital = computed(() => !['EFECTIVO', 'CREDITO'].includes(this.pay()));

  constructor() {
    this.locate();
  }

  ngOnDestroy(): void {
    const url = this.photoUrl();
    if (url) URL.revokeObjectURL(url);
  }

  protected label(c: PayChoice): string {
    return c === 'CREDITO' ? 'A crédito' : this.look[c].label;
  }

  protected icon(c: PayChoice): string {
    return c === 'CREDITO' ? 'schedule' : this.look[c].icon;
  }

  protected color(c: PayChoice): string {
    return c === 'CREDITO' ? '#b7791f' : this.look[c].color;
  }

  protected choose(c: PayChoice): void {
    this.pay.set(c);
    if (!this.partial()) this.amount = this.data.stop.balance;
  }

  protected togglePartial(): void {
    this.partial.update((v) => !v);
    if (!this.partial()) this.amount = this.data.stop.balance;
  }

  protected change(): number | null {
    if (this.pay() !== 'EFECTIVO' || !this.tendered) return null;
    return this.tendered - (this.amount || 0);
  }

  protected locate(): void {
    if (!('geolocation' in navigator)) {
      this.gps.set({ state: 'sin' });
      return;
    }
    this.gps.set({ state: 'buscando' });
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        this.gps.set({
          state: 'ok',
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        }),
      () => this.gps.set({ state: 'sin' }),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  }

  protected async onPhoto(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const blob = await compressPhoto(file);
    const old = this.photoUrl();
    if (old) URL.revokeObjectURL(old);
    this.photo.set(blob);
    this.photoUrl.set(URL.createObjectURL(blob));
  }

  protected removePhoto(): void {
    const old = this.photoUrl();
    if (old) URL.revokeObjectURL(old);
    this.photo.set(null);
    this.photoUrl.set(null);
  }

  protected amountError(): string | null {
    if (this.isCredit()) return null;
    const a = Number(this.amount);
    if (!a || a <= 0) return 'Escribe cuánto cobraste';
    if (a > this.data.stop.balance) return 'Es más de lo que debe la tienda';
    return null;
  }

  protected async confirm(): Promise<void> {
    if (this.amountError()) return;
    this.sending.set(true);
    this.error.set(null);
    const g = this.gps();
    const signature = (await this.pad()?.toBlob()) ?? null;
    const credit = this.isCredit();
    this.deliveries
      .complete(this.data.stop.orderId, {
        receivedByName: this.receiver.trim() || undefined,
        note: this.note.trim() || undefined,
        latitude: g.lat,
        longitude: g.lng,
        accuracyMeters: g.accuracy,
        paymentAmount: credit ? undefined : Number(this.amount),
        paymentMethod: credit ? undefined : (this.pay() as PaymentMethod),
        paymentReference: this.isDigital() ? this.reference.trim() || undefined : undefined,
        photo: this.photo(),
        signature,
      })
      .subscribe({
        next: (r) => {
          this.sending.set(false);
          this.done.set(r);
        },
        error: (err) => {
          this.sending.set(false);
          this.error.set(err.error?.message ?? 'No se pudo registrar la entrega. Intenta de nuevo.');
        },
      });
  }

  protected close(): void {
    this.ref.close(this.done());
  }
}
