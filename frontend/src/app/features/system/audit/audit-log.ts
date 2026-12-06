import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Observable, Subject, debounceTime, map } from 'rxjs';
import { Role } from '../../../core/auth/models/role.enum';
import { ExportRequest } from '../../../shared/export/export.service';
import { ExportMenu } from '../../../shared/export/export-menu';
import { toIsoDate } from '../../catalog/lot-utils';
import { roleLabel } from '../../users/role-ui';
import { UserAccount } from '../../users/models/user-account.model';
import { UsersService } from '../../users/users.service';
import { AuditEntry, AuditFilters, SystemService } from '../system.service';

const ACTIONS: { value: string; label: string; icon: string; tone: string }[] = [
  { value: 'CREAR', label: 'Creó', icon: 'add_circle', tone: 'good' },
  { value: 'EDITAR', label: 'Editó', icon: 'edit', tone: 'info' },
  { value: 'ELIMINAR', label: 'Eliminó', icon: 'delete', tone: 'bad' },
  { value: 'ESTADO', label: 'Cambio de estado', icon: 'swap_horiz', tone: 'info' },
  { value: 'INVENTARIO', label: 'Inventario', icon: 'inventory_2', tone: 'warn' },
  { value: 'ACCION', label: 'Acción', icon: 'bolt', tone: 'info' },
  { value: 'SEGURIDAD', label: 'Seguridad', icon: 'shield', tone: 'warn' },
  { value: 'LOGIN', label: 'Ingreso', icon: 'login', tone: 'muted' },
  { value: 'LOGIN_FALLIDO', label: 'Ingreso fallido', icon: 'gpp_bad', tone: 'bad' },
  { value: '2FA_FALLIDO', label: 'Código 2FA incorrecto', icon: 'gpp_bad', tone: 'bad' },
  { value: '2FA_ACTIVADO', label: '2FA activado', icon: 'verified_user', tone: 'good' },
  { value: '2FA_DESACTIVADO', label: '2FA desactivado', icon: 'no_encryption', tone: 'warn' },
  { value: 'CAMBIO_CLAVE', label: 'Cambio de contraseña', icon: 'password', tone: 'warn' },
  { value: 'RECUPERAR_CLAVE', label: 'Pidió recuperar clave', icon: 'lock_reset', tone: 'warn' },
  { value: 'CLAVE_RESTABLECIDA', label: 'Clave restablecida', icon: 'lock_reset', tone: 'warn' },
];

function look(action: string) {
  return ACTIONS.find((a) => a.value === action) ?? { value: action, label: action, icon: 'circle', tone: 'muted' };
}

/** Who did what and when: every change in the system, plus sign-ins and security events. */
@Component({
  selector: 'app-audit-log',
  imports: [
    DatePipe,
    FormsModule,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatTooltipModule,
    ExportMenu,
  ],
  template: `
    <div class="wh-page au-page">
      <header class="wh-head">
        <div>
          <h1>Auditoría</h1>
          <p class="subtitle">Quién hizo qué y cuándo: cambios, ingresos y eventos de seguridad.</p>
        </div>
        <sv-export-menu [source]="exportSource" />
      </header>

      <div class="au-filters">
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="au-q">
          <mat-icon matPrefix>search</mat-icon>
          <input matInput placeholder="Buscar: pedido #120, factura, producto…" [ngModel]="f().q" (ngModelChange)="search$.next($event)" />
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Usuario</mat-label>
          <mat-select [ngModel]="f().userId" (ngModelChange)="patch({ userId: $event })">
            <mat-option [value]="null">Todos</mat-option>
            @for (u of users(); track u.id) {
              <mat-option [value]="u.id">{{ u.fullName }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Módulo</mat-label>
          <mat-select [ngModel]="f().entity" (ngModelChange)="patch({ entity: $event })">
            <mat-option [value]="null">Todos</mat-option>
            @for (e of entities(); track e) {
              <mat-option [value]="e">{{ e }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Tipo</mat-label>
          <mat-select [ngModel]="f().action" (ngModelChange)="patch({ action: $event })">
            <mat-option [value]="null">Todos</mat-option>
            @for (a of actions; track a.value) {
              <mat-option [value]="a.value">{{ a.label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="au-range">
          <mat-label>Fechas</mat-label>
          <mat-date-range-input [rangePicker]="picker">
            <input matStartDate [(ngModel)]="from" placeholder="Desde" />
            <input matEndDate [(ngModel)]="to" placeholder="Hasta" (dateChange)="dates()" />
          </mat-date-range-input>
          <mat-datepicker-toggle matIconSuffix [for]="picker" />
          <mat-date-range-picker #picker />
        </mat-form-field>
        @if (filtered()) {
          <button mat-button (click)="clear()"><mat-icon>filter_alt_off</mat-icon> Limpiar</button>
        }
      </div>

      <div class="wh-kpis au-kpis">
        <div>
          <mat-icon>history</mat-icon>
          <span><small>Registros</small><strong>{{ total() }}</strong><em>{{ filtered() ? 'Con estos filtros' : 'Últimos 2 años' }}</em></span>
        </div>
        <div [class.is-bad]="failedLogins() > 0">
          <mat-icon>gpp_bad</mat-icon>
          <span><small>Ingresos fallidos</small><strong>{{ failedLogins() }}</strong><em>En lo que se ve abajo</em></span>
        </div>
        <div>
          <mat-icon>group</mat-icon>
          <span><small>Personas</small><strong>{{ people() }}</strong><em>Con actividad en la lista</em></span>
        </div>
      </div>

      <section class="au-list">
        @for (g of groups(); track g.day) {
          <h3 class="au-day">{{ g.label }}</h3>
          @for (e of g.items; track e.id) {
            <article class="au-row" [class.open]="open() === e.id" [attr.data-tone]="look(e.action).tone">
              <button class="au-main" (click)="toggle(e.id)" [attr.aria-expanded]="open() === e.id">
                <span class="au-time">{{ e.createdAt | date: 'h:mm a' }}</span>
                <span class="au-icon"><mat-icon>{{ look(e.action).icon }}</mat-icon></span>
                <span class="au-text">
                  <strong>{{ e.description || e.action }}</strong>
                  <small>
                    {{ e.userName || e.userEmail || 'Desconocido' }}
                    @if (e.userRole) { · {{ role(e.userRole) }} }
                    @if (e.ip) { · {{ e.ip }} }
                  </small>
                </span>
                @if (e.entity) { <span class="au-chip">{{ e.entity }}</span> }
                <mat-icon class="au-caret">expand_more</mat-icon>
              </button>
              @if (open() === e.id) {
                <div class="au-detail">
                  <dl>
                    <div><dt>Fecha</dt><dd class="cap">{{ e.createdAt | date: 'EEEE d MMM y, h:mm:ss a' }}</dd></div>
                    <div><dt>Tipo</dt><dd>{{ look(e.action).label }}</dd></div>
                    @if (e.userEmail) { <div><dt>Correo</dt><dd>{{ e.userEmail }}</dd></div> }
                    @if (e.path) { <div><dt>Operación</dt><dd><code>{{ e.method }} {{ e.path }}</code></dd></div> }
                    @if (e.entityId) { <div><dt>Registro</dt><dd>#{{ e.entityId }}</dd></div> }
                  </dl>
                  @if (pretty(e.details); as d) {
                    <pre>{{ d }}</pre>
                  }
                </div>
              }
            </article>
          }
        } @empty {
          @if (!loading()) {
            <div class="rp-empty big"><mat-icon>manage_search</mat-icon> No hay registros con estos filtros.</div>
          }
        }
        @if (!last() && rows().length) {
          <button mat-stroked-button class="au-more" (click)="more()" [disabled]="loading()">
            <mat-icon>expand_more</mat-icon> Ver más
          </button>
        }
      </section>
    </div>
  `,
})
export class AuditLogPage {
  private readonly system = inject(SystemService);
  private readonly usersApi = inject(UsersService);

  protected readonly actions = ACTIONS;
  protected readonly look = look;
  protected readonly f = signal<AuditFilters>({ q: '', userId: null, entity: null, action: null });
  protected readonly rows = signal<AuditEntry[]>([]);
  protected readonly total = signal(0);
  protected readonly last = signal(true);
  protected readonly loading = signal(true);
  protected readonly open = signal<number | null>(null);
  protected readonly users = signal<UserAccount[]>([]);
  protected readonly entities = signal<string[]>([]);
  protected readonly search$ = new Subject<string>();
  protected from: Date | null = null;
  protected to: Date | null = null;
  private page = 0;

  protected readonly filtered = computed(() => {
    const f = this.f();
    return !!(f.q || f.userId || f.entity || f.action || f.from || f.to);
  });
  protected readonly failedLogins = computed(
    () => this.rows().filter((r) => r.action === 'LOGIN_FALLIDO' || r.action === '2FA_FALLIDO').length,
  );
  protected readonly people = computed(() => new Set(this.rows().map((r) => r.userEmail ?? r.userName)).size);
  protected readonly groups = computed(() => {
    const out: { day: string; label: string; items: AuditEntry[] }[] = [];
    const today = toIsoDate(new Date());
    const yesterday = toIsoDate(new Date(Date.now() - 86_400_000));
    for (const r of this.rows()) {
      const day = toIsoDate(new Date(r.createdAt));
      let g = out[out.length - 1];
      if (!g || g.day !== day) {
        const label =
          day === today
            ? 'Hoy'
            : day === yesterday
              ? 'Ayer'
              : new Date(r.createdAt).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
        g = { day, label: label.charAt(0).toUpperCase() + label.slice(1), items: [] };
        out.push(g);
      }
      g.items.push(r);
    }
    return out;
  });

  protected readonly exportSource = (): Observable<ExportRequest> =>
    this.system.audit(this.f(), 0, 2000).pipe(
      map((p) => ({
        title: 'Auditoría',
        subtitle: `${p.content.length} registros`,
        columns: [
          { label: 'Fecha y hora' },
          { label: 'Usuario' },
          { label: 'Rol' },
          { label: 'Tipo' },
          { label: 'Módulo' },
          { label: 'Descripción' },
          { label: 'IP' },
        ],
        rows: p.content.map((e) => [
          new Date(e.createdAt).toLocaleString('es-CO'),
          e.userName ?? e.userEmail ?? null,
          e.userRole ? this.role(e.userRole) : null,
          look(e.action).label,
          e.entity ?? null,
          e.description ?? null,
          e.ip ?? null,
        ]),
      })),
    );

  constructor() {
    this.usersApi.list().subscribe((u) => this.users.set(u.sort((a, b) => a.fullName.localeCompare(b.fullName))));
    this.system.auditEntities().subscribe((e) => this.entities.set(e));
    this.search$.pipe(debounceTime(350)).subscribe((q) => this.patch({ q }));
    this.load();
  }

  protected role(r: string): string {
    return roleLabel(r as Role);
  }

  protected patch(p: Partial<AuditFilters>): void {
    this.f.update((f) => ({ ...f, ...p }));
    this.load();
  }

  protected dates(): void {
    this.patch({ from: this.from ? toIsoDate(this.from) : null, to: this.to ? toIsoDate(this.to) : null });
  }

  protected clear(): void {
    this.from = this.to = null;
    this.f.set({ q: '', userId: null, entity: null, action: null });
    this.load();
  }

  protected toggle(id: number): void {
    this.open.set(this.open() === id ? null : id);
  }

  protected pretty(details?: string): string | null {
    if (!details) return null;
    try {
      return JSON.stringify(JSON.parse(details), null, 2);
    } catch {
      return details;
    }
  }

  protected more(): void {
    this.page++;
    this.fetch(true);
  }

  private load(): void {
    this.page = 0;
    this.fetch(false);
  }

  private fetch(append: boolean): void {
    this.loading.set(true);
    this.system.audit(this.f(), this.page).subscribe({
      next: (p) => {
        this.rows.set(append ? [...this.rows(), ...p.content] : p.content);
        this.total.set(p.totalElements);
        this.last.set(p.last);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
