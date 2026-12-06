import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { saveBlob } from '../../../shared/export/export.service';
import { BackupFile, BackupStatus, SystemService } from '../system.service';

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

/** The nightly database copies: how fresh the last one is, download any, ask for one now. */
@Component({
  selector: 'app-backups',
  imports: [DatePipe, MatButtonModule, MatIconModule, MatTooltipModule],
  template: `
    <div class="wh-page bk-page">
      <header class="wh-head">
        <div>
          <h1>Copias de seguridad</h1>
          <p class="subtitle">Copia completa de la base de datos cada noche a las 2:00 a. m., y antes de cada actualización.</p>
        </div>
        <button mat-flat-button color="primary" (click)="run()" [disabled]="!s()?.available || s()?.pending || running()">
          <mat-icon>backup</mat-icon> {{ s()?.pending ? 'Copiando…' : 'Copiar ahora' }}
        </button>
      </header>

      @if (s(); as st) {
        @if (!st.available) {
          <div class="bk-banner bad">
            <mat-icon>error</mat-icon>
            <span><strong>La carpeta de copias no está conectada al servidor.</strong>
              Revisa el servicio <code>backup</code> y la variable BACKUP_DIR en el VPS.</span>
          </div>
        } @else if (st.lastError) {
          <div class="bk-banner bad">
            <mat-icon>error</mat-icon>
            <span><strong>La última copia falló.</strong> {{ st.lastError }}</span>
          </div>
        } @else if (st.stale) {
          <div class="bk-banner warn">
            <mat-icon>warning</mat-icon>
            <span><strong>No hay una copia reciente.</strong>
              {{ st.last ? 'La última tiene ' + st.hoursSinceLast + ' horas.' : 'Aún no se ha hecho ninguna.' }}
              Haz una ahora con «Copiar ahora».</span>
          </div>
        } @else {
          <div class="bk-banner ok">
            <mat-icon>verified</mat-icon>
            <span><strong>Todo en orden.</strong> La base de datos está respaldada.</span>
          </div>
        }

        <div class="wh-kpis">
          <div [class.is-good]="!st.stale" [class.is-warn]="st.stale">
            <mat-icon>schedule</mat-icon>
            <span><small>Última copia</small>
              <strong>{{ st.last ? ago(st.last.createdAt) : '—' }}</strong>
              <em>{{ st.last ? (st.last.createdAt | date: 'd MMM, h:mm a') : 'Sin copias' }}</em></span>
          </div>
          <div>
            <mat-icon>inventory_2</mat-icon>
            <span><small>Copias guardadas</small><strong>{{ st.files.length }}</strong><em>Se guardan 14 días</em></span>
          </div>
          <div>
            <mat-icon>storage</mat-icon>
            <span><small>Espacio usado</small><strong>{{ size(st.totalSize) }}</strong>
              <em>{{ st.last ? 'Última: ' + size(st.last.size) : '' }}</em></span>
          </div>
        </div>

        <section class="rp-card bk-list">
          @for (f of st.files; track f.name; let i = $index) {
            <div class="bk-row">
              <span class="bk-ico" [class.first]="i === 0"><mat-icon>{{ icon(f) }}</mat-icon></span>
              <div class="bk-name">
                <strong>{{ f.createdAt | date: "EEEE d 'de' MMMM, h:mm a" }}</strong>
                <small>{{ f.kind }} · {{ size(f.size) }}</small>
              </div>
              <button mat-icon-button (click)="download(f)" [disabled]="downloading() === f.name" matTooltip="Descargar">
                <mat-icon>download</mat-icon>
              </button>
            </div>
          } @empty {
            <p class="rp-empty">Todavía no hay copias.</p>
          }
        </section>

        <section class="rp-card bk-help">
          <h2><mat-icon>settings_backup_restore</mat-icon> ¿Cómo se restaura?</h2>
          <p>
            Restaurar reemplaza <b>toda</b> la base de datos, por eso se hace en el servidor y no desde aquí. En el VPS,
            desde la carpeta de la app:
          </p>
          <pre>./backup/restore.sh {{ backupDir }}/{{ st.last?.name ?? 'surtiventas-AAAAMMDD-HHMMSS.sql.gz' }}</pre>
          <p class="muted">Antes de restaurar, el script guarda una copia del estado actual por si hay que deshacer.</p>
        </section>
      } @else if (loading()) {
        <div class="rp-loading">Cargando…</div>
      }
    </div>
  `,
})
export class BackupsPage {
  private readonly system = inject(SystemService);
  private readonly snack = inject(MatSnackBar);

  protected readonly s = signal<BackupStatus | null>(null);
  protected readonly loading = signal(true);
  protected readonly running = signal(false);
  protected readonly downloading = signal<string | null>(null);
  protected readonly size = fileSize;
  protected readonly backupDir = '/var/backups/surtiventas';
  private poll?: ReturnType<typeof setInterval>;

  protected readonly pending = computed(() => this.s()?.pending ?? false);

  constructor() {
    this.load();
    inject(DestroyRef).onDestroy(() => clearInterval(this.poll));
  }

  protected ago(iso: string): string {
    const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (min < 1) return 'Ahora';
    if (min < 60) return `Hace ${min} min`;
    const h = Math.round(min / 60);
    if (h < 48) return `Hace ${h} h`;
    return `Hace ${Math.round(h / 24)} días`;
  }

  protected icon(f: BackupFile): string {
    if (f.kind === 'Manual') return 'touch_app';
    if (f.kind === 'Antes de actualizar') return 'system_update_alt';
    if (f.kind === 'Antes de restaurar') return 'settings_backup_restore';
    return 'nightlight';
  }

  protected run(): void {
    this.running.set(true);
    this.system.runBackup().subscribe({
      next: () => {
        this.running.set(false);
        this.snack.open('Copia pedida. Estará lista en menos de un minuto.', 'OK', { duration: 4000 });
        this.load();
        this.watch();
      },
      error: () => this.running.set(false),
    });
  }

  protected download(f: BackupFile): void {
    this.downloading.set(f.name);
    this.system.downloadBackup(f.name).subscribe({
      next: (blob) => {
        saveBlob(blob, f.name);
        this.downloading.set(null);
      },
      error: () => this.downloading.set(null),
    });
  }

  /** While a copy is pending, check every 5 s until the container picks it up. */
  private watch(): void {
    clearInterval(this.poll);
    let n = 0;
    this.poll = setInterval(() => {
      if (++n > 36 || !this.pending()) {
        clearInterval(this.poll);
        return;
      }
      this.load();
    }, 5000);
  }

  private load(): void {
    this.system.backups().subscribe({
      next: (s) => {
        const wasPending = this.s()?.pending;
        this.s.set(s);
        this.loading.set(false);
        if (wasPending && !s.pending) this.snack.open('Copia de seguridad lista', 'OK', { duration: 3000 });
      },
      error: () => this.loading.set(false),
    });
  }
}
