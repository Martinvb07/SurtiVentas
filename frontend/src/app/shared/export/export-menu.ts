import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Observable, switchMap } from 'rxjs';
import { ExportKind, ExportRequest, ExportService } from './export.service';

/**
 * "Exportar" button: downloads the current list (with its filters) as Excel
 * or PDF. The page passes a function that builds the rows when clicked.
 */
@Component({
  selector: 'sv-export-menu',
  imports: [MatButtonModule, MatIconModule, MatMenuModule, MatTooltipModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      mat-stroked-button
      class="sv-export-btn"
      [matMenuTriggerFor]="menu"
      [disabled]="busy()"
      matTooltip="Descargar esta lista con los filtros actuales"
    >
      <mat-icon>{{ busy() ? 'hourglass_top' : 'download' }}</mat-icon>
      <span class="sv-export-btn__label">{{ busy() ? 'Generando…' : 'Exportar' }}</span>
    </button>
    <mat-menu #menu="matMenu" xPosition="before">
      <button mat-menu-item (click)="run('xlsx')">
        <mat-icon class="sv-export-xlsx">table_view</mat-icon>
        <span>Excel (.xlsx)</span>
      </button>
      <button mat-menu-item (click)="run('pdf')">
        <mat-icon class="sv-export-pdf">picture_as_pdf</mat-icon>
        <span>PDF</span>
      </button>
    </mat-menu>
  `,
  styles: `
    .sv-export-btn {
      height: 40px;
      border-radius: 12px !important;
      font-weight: 700;
    }
    .sv-export-xlsx { color: #1d7044 !important; }
    .sv-export-pdf { color: #c4483a !important; }
    @media (max-width: 639.98px) {
      .sv-export-btn__label { display: none; }
      .sv-export-btn { min-width: 40px; padding: 0 8px !important; }
      .sv-export-btn mat-icon { margin: 0 !important; }
    }
  `,
})
export class ExportMenu {
  readonly source = input.required<() => Observable<ExportRequest>>();
  private readonly exporter = inject(ExportService);
  private readonly snackBar = inject(MatSnackBar);
  protected readonly busy = signal(false);

  protected run(kind: ExportKind): void {
    this.busy.set(true);
    this.source()()
      .pipe(switchMap((req) => this.exporter.download(kind, req)))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.snackBar.open(kind === 'xlsx' ? 'Excel descargado' : 'PDF descargado', 'Cerrar', { duration: 2500 });
        },
        error: () => {
          this.busy.set(false);
          this.snackBar.open('No se pudo generar el archivo. Intenta de nuevo.', 'Cerrar', { duration: 4000 });
        },
      });
  }
}
