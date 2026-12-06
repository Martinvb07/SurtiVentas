import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { Role } from '../../../core/auth/models/role.enum';
import { ScanDialog } from '../../../shared/ui/scan/scan-dialog';
import { scanFeedback } from '../../../shared/ui/scan/scanner';
import { CatalogService } from '../catalog.service';
import { InventoryCount, InventoryCountLine } from '../models/product.model';

type LineFilter = 'all' | 'pending' | 'diff';

/**
 * One physical count. The warehouse scans packages (each read adds units) or
 * types the quantity per product; it counts blind. The administrator sees the
 * differences live and closes the count, which adjusts the stock.
 */
@Component({
  selector: 'app-count-page',
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    MatTooltipModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './count-page.html',
})
export class CountPage {
  private readonly catalog = inject(CatalogService);
  private readonly dialog = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly scanInput = viewChild<ElementRef<HTMLInputElement>>('scanInput');

  protected readonly count = signal<InventoryCount | null>(null);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly filter = signal<LineFilter>('all');
  protected readonly search = signal('');
  protected readonly hit = signal<number | null>(null);
  protected code = '';
  protected perRead = 1;

  protected readonly isAdmin = computed(() => this.auth.currentUser()?.role === Role.ADMINISTRADOR);
  protected readonly isOpen = computed(() => this.count()?.status === 'EN_CURSO');
  protected readonly pct = computed(() => {
    const c = this.count();
    return c && c.totalLines ? (c.countedLines / c.totalLines) * 100 : 0;
  });
  protected readonly lines = computed(() => {
    const c = this.count();
    if (!c) return [];
    const q = this.search().trim().toLowerCase();
    return c.lines.filter((l) => {
      if (this.filter() === 'pending' && l.counted != null) return false;
      if (this.filter() === 'diff' && !l.difference) return false;
      if (!q) return true;
      return l.productName.toLowerCase().includes(q) || l.sku.toLowerCase().includes(q) || (l.barcode ?? '').includes(q);
    });
  });
  protected readonly pending = computed(() => (this.count()?.totalLines ?? 0) - (this.count()?.countedLines ?? 0));

  constructor() {
    queueMicrotask(() => this.load());
  }

  private load(): void {
    this.catalog.count(Number(this.route.snapshot.paramMap.get('id'))).subscribe({
      next: (c) => {
        this.count.set(c);
        this.loading.set(false);
        setTimeout(() => this.scanInput()?.nativeElement.focus(), 50);
      },
      error: () => this.loading.set(false),
    });
  }

  /** A USB scanner types the code and presses Enter; typing works the same. */
  protected async submitCode(): Promise<void> {
    const code = this.code.trim();
    if (!code) return;
    this.code = '';
    const label = await this.scan(code);
    scanFeedback(label != null);
  }

  /** Continuous camera reading: every package read adds units. */
  protected openCamera(): void {
    this.dialog.open(ScanDialog, {
      width: '440px',
      maxWidth: '96vw',
      data: { title: 'Contar con la cámara', onCode: (code: string) => this.scan(code) },
    });
  }

  private async scan(code: string): Promise<string | null> {
    const c = this.count();
    if (!c) return null;
    const qty = Math.max(1, Math.floor(this.perRead || 1));
    try {
      const updated = await firstValueFrom(this.catalog.scanCount(c.id, code, qty));
      this.count.set(updated);
      const line = updated.lines.find((l) => l.barcode === code || l.sku.toLowerCase() === code.toLowerCase());
      if (line) this.flash(line.productId);
      return line ? `${line.productName} · llevas ${line.counted}` : code;
    } catch (e) {
      const message = (e as { error?: { message?: string } }).error?.message ?? 'Código no reconocido';
      this.snack.open(message, 'Cerrar', { duration: 3500 });
      return null;
    }
  }

  protected step(line: InventoryCountLine, delta: number): void {
    this.set(line, Math.max(0, (line.counted ?? 0) + delta));
  }

  protected typed(line: InventoryCountLine, value: string): void {
    if (value === '') return;
    const n = Math.max(0, Math.floor(Number(value)));
    if (!Number.isFinite(n) || n === line.counted) return;
    this.set(line, n);
  }

  private set(line: InventoryCountLine, counted: number): void {
    const c = this.count();
    if (!c || !this.isOpen()) return;
    this.catalog.recordCount(c.id, line.productId, counted).subscribe({
      next: (updated) => {
        this.count.set(updated);
        this.flash(line.productId);
      },
      error: (e) => this.snack.open(e.error?.message ?? 'No se pudo guardar', 'Cerrar', { duration: 4000 }),
    });
  }

  protected close(): void {
    const c = this.count();
    if (!c) return;
    const parts = [
      `${c.countedLines} de ${c.totalLines} productos contados.`,
      c.shortageUnits ? `Faltantes: ${c.shortageUnits} und.` : '',
      c.surplusUnits ? `Sobrantes: ${c.surplusUnits} und.` : '',
      this.pending() ? `Los ${this.pending()} sin contar se dejan como están.` : '',
      '¿Cerrar el conteo y ajustar el inventario?',
    ];
    if (!confirm(parts.filter(Boolean).join('\n'))) return;
    this.busy.set(true);
    this.catalog.closeCount(c.id).subscribe({
      next: (updated) => {
        this.busy.set(false);
        this.count.set(updated);
        this.filter.set('diff');
        this.snack.open('Conteo cerrado: inventario ajustado', 'Cerrar', { duration: 4000 });
      },
      error: (e) => {
        this.busy.set(false);
        this.snack.open(e.error?.message ?? 'No se pudo cerrar', 'Cerrar', { duration: 4500 });
      },
    });
  }

  protected cancel(): void {
    const c = this.count();
    if (!c || !confirm('¿Anular este conteo? No se ajusta nada del inventario.')) return;
    this.catalog.cancelCount(c.id).subscribe((updated) => this.count.set(updated));
  }

  private flash(productId: number): void {
    this.hit.set(productId);
    setTimeout(() => {
      document.getElementById('cf-line-' + productId)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
    setTimeout(() => this.hit() === productId && this.hit.set(null), 1200);
  }
}
