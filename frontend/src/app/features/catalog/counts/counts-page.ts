import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { CatalogService } from '../catalog.service';
import { Category } from '../models/category.model';
import { InventoryCount } from '../models/product.model';

/** Conteo físico: past and running counts, and starting a new one. */
@Component({
  selector: 'app-counts-page',
  imports: [CurrencyPipe, DatePipe, RouterLink, MatButtonModule, MatIconModule, MatProgressBarModule, EmptyState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="wh-page">
      <header class="wh-head">
        <div>
          <h1>Conteo físico</h1>
          <p class="subtitle">Cuenta lo que hay en los estantes con el lector o a mano. Al cerrar, el sistema se ajusta a lo contado.</p>
        </div>
        <div class="sv-head-actions">
          <button mat-flat-button class="new-button" (click)="start()" [disabled]="!!open()">
            <mat-icon>add</mat-icon>
            Nuevo conteo
          </button>
        </div>
      </header>

      @if (loading()) {
        <mat-progress-bar mode="indeterminate" />
      }

      @if (!loading() && counts().length === 0) {
        <sv-empty
          icon="fact_check"
          title="Aún no hay conteos"
          hint="Haz el primero: el bodeguero cuenta y tú apruebas los ajustes."
          actionLabel="Empezar conteo"
          (action)="start()"
        />
      }

      <div class="cf-cards">
        @for (c of counts(); track c.id) {
          <a class="cf-card" [class.cf-card--open]="c.status === 'EN_CURSO'" [routerLink]="[c.id]">
            <div class="cf-card__head">
              <strong>{{ c.scope }}</strong>
              <span class="cf-status" [attr.data-s]="c.status">{{ statusLabel[c.status] }}</span>
            </div>
            <div class="cf-card__meta">
              {{ c.countNumber }} · {{ c.createdByName }} · {{ c.createdAt | date: 'd MMM, h:mm a' }}
            </div>
            <div class="cf-progress">
              <div class="cf-progress__bar"><span [style.width.%]="pct(c)"></span></div>
              <small>{{ c.countedLines }} de {{ c.totalLines }} productos contados</small>
            </div>
            @if (c.shortageValue != null && (c.shortageUnits || c.surplusUnits)) {
              <div class="cf-card__diffs">
                @if (c.shortageUnits) {
                  <span class="short">−{{ c.shortageUnits }} und · {{ c.shortageValue | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</span>
                }
                @if (c.surplusUnits) {
                  <span class="surplus">+{{ c.surplusUnits }} und · {{ c.surplusValue | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</span>
                }
              </div>
            } @else if (c.status === 'CERRADO') {
              <div class="cf-card__diffs"><span class="surplus">Sin diferencias</span></div>
            }
          </a>
        }
      </div>
    </div>
  `,
})
export class CountsPage {
  private readonly catalog = inject(CatalogService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);

  protected readonly counts = signal<InventoryCount[]>([]);
  protected readonly loading = signal(true);
  protected readonly open = computed(() => this.counts().find((c) => c.status === 'EN_CURSO'));
  protected readonly statusLabel: Record<string, string> = { EN_CURSO: 'En curso', CERRADO: 'Cerrado', ANULADO: 'Anulado' };

  constructor() {
    this.catalog.counts().subscribe({
      next: (c) => {
        this.counts.set(c);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  protected pct(c: InventoryCount): number {
    return c.totalLines ? (c.countedLines / c.totalLines) * 100 : 0;
  }

  protected start(): void {
    const running = this.open();
    if (running) {
      this.router.navigate(['/app/catalog/counts', running.id]);
      return;
    }
    this.dialog
      .open(StartCountDialog, { width: '420px', maxWidth: '96vw' })
      .afterClosed()
      .subscribe((request?: { categoryId: number | null; note: string }) => {
        if (!request) return;
        this.catalog.startCount(request.categoryId, request.note || null).subscribe({
          next: (count) => this.router.navigate(['/app/catalog/counts', count.id]),
          error: (e) => this.snack.open(e.error?.message ?? 'No se pudo empezar el conteo', 'Cerrar', { duration: 4500 }),
        });
      });
  }
}

@Component({
  selector: 'app-start-count-dialog',
  imports: [FormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatIconModule],
  template: `
    <h2 mat-dialog-title>Nuevo conteo</h2>
    <mat-dialog-content class="cf-start">
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>¿Qué vas a contar?</mat-label>
        <mat-select [(ngModel)]="categoryId">
          <mat-option [value]="0">Todo el inventario</mat-option>
          @for (c of categories(); track c.id) {
            <mat-option [value]="c.id">Solo {{ c.name }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Nota (opcional)</mat-label>
        <input matInput [(ngModel)]="note" maxlength="255" placeholder="Cierre de mes, bodega 1…" />
      </mat-form-field>
      <p class="cf-blind">
        <mat-icon>visibility_off</mat-icon>
        El bodeguero cuenta a ciegas: no ve cuánto dice el sistema, así el conteo es real.
      </p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Cancelar</button>
      <button mat-flat-button class="new-button" (click)="confirm()">Empezar</button>
    </mat-dialog-actions>
  `,
})
export class StartCountDialog {
  private readonly catalog = inject(CatalogService);
  private readonly ref = inject(MatDialogRef<StartCountDialog>);
  protected readonly categories = signal<Category[]>([]);
  protected categoryId = 0;
  protected note = '';

  constructor() {
    this.catalog.getCategories().subscribe((c) => this.categories.set(c));
  }

  protected confirm(): void {
    this.ref.close({ categoryId: this.categoryId || null, note: this.note.trim() });
  }
}
