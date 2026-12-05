import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, inject, output, signal, viewChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/**
 * Finger/mouse signature pad. Draws smooth strokes on a high-DPI canvas and
 * hands back a transparent PNG; emits whether it has ink so forms can react.
 */
@Component({
  selector: 'sv-signature-pad',
  imports: [MatIconModule],
  template: `
    <div class="sp" [class.has-ink]="hasInk()">
      <canvas #canvas></canvas>
      @if (!hasInk()) {
        <span class="sp__hint"><mat-icon>gesture</mat-icon>Firme aquí con el dedo</span>
      }
      <span class="sp__line"></span>
      @if (hasInk()) {
        <button type="button" class="sp__clear" (click)="clear()"><mat-icon>ink_eraser</mat-icon>Borrar</button>
      }
    </div>
  `,
  styles: `
    .sp {
      position: relative;
      height: 170px;
      border-radius: 14px;
      border: 1.5px dashed var(--sv-border-hover);
      background: var(--sv-surface-2, var(--sv-surface));
      touch-action: none;
      overflow: hidden;
      transition: border-color var(--sv-dur) ease;
    }
    .sp.has-ink { border-style: solid; border-color: var(--sv-primary); }
    canvas { position: absolute; inset: 0; width: 100%; height: 100%; cursor: crosshair; }
    .sp__hint {
      position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 8px;
      color: var(--sv-text-muted); font-size: 14px; font-weight: 600; pointer-events: none;
    }
    .sp__line {
      position: absolute; left: 24px; right: 24px; bottom: 34px; border-bottom: 1px solid var(--sv-border);
      pointer-events: none;
    }
    .sp__clear {
      position: absolute; top: 8px; right: 8px; display: inline-flex; align-items: center; gap: 4px;
      padding: 4px 10px; border: 0; border-radius: 999px; background: var(--sv-surface); color: var(--sv-text-secondary);
      font: inherit; font-size: 12px; font-weight: 700; box-shadow: var(--sv-shadow-sm); cursor: pointer;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
    }
  `,
})
export class SignaturePad implements AfterViewInit, OnDestroy {
  private readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly zone = inject(NgZone);
  readonly hasInk = signal(false);
  readonly changed = output<boolean>();

  private ctx!: CanvasRenderingContext2D;
  private drawing = false;
  private last: { x: number; y: number } | null = null;
  private resizeObserver?: ResizeObserver;
  private readonly cleanups: (() => void)[] = [];

  ngAfterViewInit(): void {
    const canvas = this.canvasRef().nativeElement;
    this.ctx = canvas.getContext('2d')!;
    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);

    this.zone.runOutsideAngular(() => {
      const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void) => {
        canvas.addEventListener(type, fn as EventListener);
        this.cleanups.push(() => canvas.removeEventListener(type, fn as EventListener));
      };
      on('pointerdown', (e) => {
        canvas.setPointerCapture(e.pointerId);
        this.drawing = true;
        this.last = this.point(e);
        this.dot(this.last);
      });
      on('pointermove', (e) => {
        if (!this.drawing || !this.last) return;
        const p = this.point(e);
        this.ctx.beginPath();
        this.ctx.moveTo(this.last.x, this.last.y);
        const mid = { x: (this.last.x + p.x) / 2, y: (this.last.y + p.y) / 2 };
        this.ctx.quadraticCurveTo(this.last.x, this.last.y, mid.x, mid.y);
        this.ctx.lineTo(p.x, p.y);
        this.ctx.stroke();
        this.last = p;
      });
      const end = () => {
        if (!this.drawing) return;
        this.drawing = false;
        this.last = null;
        if (!this.hasInk()) this.zone.run(() => {
          this.hasInk.set(true);
          this.changed.emit(true);
        });
      };
      on('pointerup', end);
      on('pointercancel', end);
      on('pointerleave', end);
    });
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.cleanups.forEach((c) => c());
  }

  clear(): void {
    const c = this.canvasRef().nativeElement;
    this.ctx.clearRect(0, 0, c.width, c.height);
    this.hasInk.set(false);
    this.changed.emit(false);
  }

  /** The signature as a transparent PNG, or null when nothing was drawn. */
  toBlob(): Promise<Blob | null> {
    if (!this.hasInk()) return Promise.resolve(null);
    return new Promise((resolve) => this.canvasRef().nativeElement.toBlob((b) => resolve(b), 'image/png'));
  }

  private resize(): void {
    const c = this.canvasRef().nativeElement;
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    // Layout size, not getBoundingClientRect: the dialog opens with a scale
    // animation and a transformed rect would leave the canvas stretched.
    const width = c.offsetWidth;
    const height = c.offsetHeight;
    if (!width || !height) return;
    const w = Math.round(width * ratio);
    const h = Math.round(height * ratio);
    if (c.width === w && c.height === h) return;
    const keep = this.hasInk() ? c.toDataURL() : null;
    c.width = w;
    c.height = h;
    this.ctx.scale(ratio, ratio);
    this.ctx.lineWidth = 2.4;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.ctx.strokeStyle = '#10233d';
    this.ctx.fillStyle = '#10233d';
    if (keep) {
      const img = new Image();
      img.onload = () => this.ctx.drawImage(img, 0, 0, width, height);
      img.src = keep;
    }
  }

  private point(e: PointerEvent): { x: number; y: number } {
    const c = this.canvasRef().nativeElement;
    const r = c.getBoundingClientRect();
    const sx = r.width ? c.offsetWidth / r.width : 1;
    const sy = r.height ? c.offsetHeight / r.height : 1;
    return { x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy };
  }

  private dot(p: { x: number; y: number }): void {
    this.ctx.beginPath();
    this.ctx.arc(p.x, p.y, 1.2, 0, Math.PI * 2);
    this.ctx.fill();
  }
}
