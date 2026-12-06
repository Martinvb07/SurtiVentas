import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, OnInit, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { CodeDetector, createDetector, scanFeedback } from './scanner';

export interface ScanDialogData {
  title?: string;
  /**
   * Continuous mode (counting): every read is handed to this callback and the
   * camera stays open. It returns the label to show (e.g. the product name),
   * or null when the code was not accepted.
   */
  onCode?: (code: string) => Promise<string | null>;
}

/**
 * Camera barcode reader. In single mode it closes with the code read; in
 * continuous mode it keeps reading and shows the last result. A typed code
 * (or a USB scanner, which types and presses Enter) works the same way.
 */
@Component({
  selector: 'sv-scan-dialog',
  imports: [FormsModule, MatDialogModule, MatButtonModule, MatIconModule, MatFormFieldModule, MatInputModule, MatProgressSpinnerModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title class="sd-title"><mat-icon>barcode_reader</mat-icon>{{ data.title ?? 'Escanear código' }}</h2>
    <mat-dialog-content class="sd-body">
      <div class="sd-view" [class.sd-view--hit]="flash()">
        <video #video playsinline muted></video>
        @if (state() === 'starting') {
          <div class="sd-overlay"><mat-spinner diameter="36" /><span>Abriendo la cámara…</span></div>
        } @else if (state() === 'error') {
          <div class="sd-overlay sd-overlay--error">
            <mat-icon>no_photography</mat-icon>
            <span>{{ error() }}</span>
          </div>
        } @else {
          <div class="sd-frame"><span class="sd-laser"></span></div>
        }
      </div>
      @if (last(); as l) {
        <div class="sd-last" [class.sd-last--bad]="!l.ok">
          <mat-icon>{{ l.ok ? 'check_circle' : 'error' }}</mat-icon>
          <div><strong>{{ l.label }}</strong><small>{{ l.code }}</small></div>
          @if (l.ok && l.times > 1) {
            <span class="sd-times" title="Lecturas seguidas">{{ l.times }} lecturas</span>
          }
        </div>
      }
      <form class="sd-manual" (ngSubmit)="submitTyped()">
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>O escribe / usa el lector USB</mat-label>
          <input matInput name="typed" [(ngModel)]="typed" autocomplete="off" inputmode="numeric" />
          <mat-icon matPrefix>keyboard</mat-icon>
        </mat-form-field>
        <button mat-stroked-button type="submit" [disabled]="!typed.trim()">Usar</button>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-flat-button class="new-button" mat-dialog-close>{{ data.onCode ? 'Listo' : 'Cancelar' }}</button>
    </mat-dialog-actions>
  `,
})
export class ScanDialog implements OnInit, OnDestroy {
  protected readonly data = inject<ScanDialogData>(MAT_DIALOG_DATA, { optional: true }) ?? {};
  private readonly ref = inject(MatDialogRef<ScanDialog, string>);
  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');

  protected readonly state = signal<'starting' | 'live' | 'error'>('starting');
  protected readonly error = signal('');
  protected readonly flash = signal(false);
  protected readonly last = signal<{ code: string; label: string; ok: boolean; times: number } | null>(null);
  protected typed = '';

  private stream: MediaStream | null = null;
  private detector: CodeDetector | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private busy = false;
  private stopped = false;
  private lastCode = '';
  private lastAt = 0;

  async ngOnInit(): Promise<void> {
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('nocam');
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      if (this.stopped) return this.release();
      const video = this.video().nativeElement;
      video.srcObject = this.stream;
      await video.play();
      this.detector = await createDetector();
      this.state.set('live');
      this.loop();
    } catch (e) {
      this.state.set('error');
      const name = (e as { name?: string })?.name;
      this.error.set(
        name === 'NotAllowedError'
          ? 'No diste permiso para usar la cámara. Puedes escribir el código abajo.'
          : 'No se encontró una cámara. Escribe el código o usa un lector USB.',
      );
    }
  }

  ngOnDestroy(): void {
    this.stopped = true;
    this.release();
  }

  protected submitTyped(): void {
    const code = this.typed.trim();
    if (!code) return;
    this.typed = '';
    void this.handle(code, true);
  }

  private loop(): void {
    if (this.stopped) return;
    this.timer = setTimeout(async () => {
      const video = this.video().nativeElement;
      if (!this.busy && this.detector && video.readyState >= 2) {
        try {
          const codes = await this.detector.detect(video);
          if (codes.length) await this.handle(codes[0].rawValue, false);
        } catch {
          /* a frame that could not be read */
        }
      }
      this.loop();
    }, 180);
  }

  private async handle(code: string, typed: boolean): Promise<void> {
    const now = Date.now();
    // The camera sees the same package many times per second: one read per 1.5 s.
    if (!typed && code === this.lastCode && now - this.lastAt < 1500) return;
    this.lastCode = code;
    this.lastAt = now;

    if (!this.data.onCode) {
      scanFeedback(true);
      this.ref.close(code);
      return;
    }
    this.busy = true;
    try {
      const label = await this.data.onCode(code);
      scanFeedback(label != null);
      const prev = this.last();
      this.last.set({
        code,
        label: label ?? 'Código no reconocido',
        ok: label != null,
        times: label != null && prev?.code === code && prev.ok ? prev.times + 1 : 1,
      });
      if (label != null) {
        this.flash.set(true);
        setTimeout(() => this.flash.set(false), 350);
      }
    } finally {
      this.busy = false;
    }
  }

  private release(): void {
    if (this.timer) clearTimeout(this.timer);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
  }
}
