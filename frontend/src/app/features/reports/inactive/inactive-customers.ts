import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router } from '@angular/router';
import { Observable, of } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { Role } from '../../../core/auth/models/role.enum';
import { ExportRequest } from '../../../shared/export/export.service';
import { ExportMenu } from '../../../shared/export/export-menu';
import { persistedSignal } from '../../../shared/ui/persisted/persisted-signal';
import { whatsappUrl } from '../../billing/collection.service';
import { InactiveCustomer } from '../models/report.model';
import { ReportsService } from '../reports.service';

/** Colombian mobile numbers go to WhatsApp with the 57 prefix. */
export function waPhone(phone?: string): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('3')) return '57' + digits;
  if (digits.length === 12 && digits.startsWith('57')) return digits;
  return null;
}

/** Stores that stopped buying: who they are, how much they used to buy, one tap to call them back. */
@Component({
  selector: 'app-inactive-customers',
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatTooltipModule,
    ExportMenu,
  ],
  template: `
    <div class="wh-page rp-page">
      <header class="wh-head">
        <div>
          <h1>Tiendas inactivas</h1>
          <p class="subtitle">
            {{ isSeller() ? 'Tus tiendas' : 'Tiendas' }} que no compran hace un tiempo. Primero las que más compraban.
          </p>
        </div>
        <sv-export-menu [source]="exportSource" />
      </header>

      <div class="rp-filters">
        <div class="wh-seg">
          @for (d of options; track d) {
            <button [class.is-active]="days() === d" (click)="setDays(d)">+{{ d }} días</button>
          }
        </div>
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="rp-search">
          <mat-icon matPrefix>search</mat-icon>
          <input matInput placeholder="Buscar tienda o vendedor" [ngModel]="query()" (ngModelChange)="query.set($event)" />
        </mat-form-field>
      </div>

      <div class="wh-kpis">
        <div class="is-warn">
          <mat-icon>person_off</mat-icon>
          <span><small>Tiendas sin comprar</small><strong>{{ list().length }}</strong>
            <em>{{ never() }} nunca han comprado</em></span>
        </div>
        <div>
          <mat-icon>trending_down</mat-icon>
          <span><small>Pedido promedio perdido</small><strong>{{ atRisk() | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong>
            <em>Suma del ticket promedio de cada tienda</em></span>
        </div>
        <div [class.is-bad]="debt() > 0">
          <mat-icon>account_balance_wallet</mat-icon>
          <span><small>Saldo que deben</small><strong>{{ debt() | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</strong>
            <em>Cartera de estas tiendas</em></span>
        </div>
      </div>

      <div class="rp-cards">
        @for (c of filtered(); track c.customerId) {
          <article class="rp-cust" [class.cold]="c.daysInactive >= 90">
            <div class="rp-cust-head">
              <div class="rp-cust-name">
                <strong>{{ c.storeName }}</strong>
                <small>{{ c.ownerName }}{{ c.sellerName && !isSeller() ? ' · ' + c.sellerName : '' }}</small>
              </div>
              <span class="rp-days" [class.cold]="c.daysInactive >= 90">
                {{ c.daysInactive }} días
              </span>
            </div>
            <dl>
              <div><dt>Última compra</dt><dd>{{ c.lastOrderAt ? (c.lastOrderAt | date: 'd MMM y') : 'Nunca' }}</dd></div>
              <div><dt>Pedidos</dt><dd>{{ c.orders }}</dd></div>
              <div><dt>Ticket promedio</dt><dd>{{ c.avgTicket | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</dd></div>
              <div><dt>Debe</dt><dd [class.neg]="c.currentDebt > 0">{{ c.currentDebt | currency: 'COP' : 'symbol-narrow' : '1.0-0' }}</dd></div>
            </dl>
            <div class="rp-cust-actions">
              @if (wa(c); as url) {
                <a mat-stroked-button class="rp-wa" [href]="url" target="_blank" rel="noopener">
                  <mat-icon>chat</mat-icon> WhatsApp
                </a>
              }
              @if (c.phone) {
                <a mat-stroked-button [href]="'tel:' + c.phone"><mat-icon>call</mat-icon> Llamar</a>
              }
              <button mat-flat-button color="primary" (click)="newOrder(c)">
                <mat-icon>add_shopping_cart</mat-icon> Tomar pedido
              </button>
            </div>
          </article>
        } @empty {
          @if (!loading()) {
            <div class="rp-empty big">
              <mat-icon>celebration</mat-icon>
              Todas las tiendas han comprado en los últimos {{ days() }} días.
            </div>
          }
        }
      </div>
    </div>
  `,
})
export class InactiveCustomersPage {
  private readonly reports = inject(ReportsService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly options = [15, 30, 60, 90];
  protected readonly days = persistedSignal('report_inactive_days', 30);
  protected readonly query = signal('');
  protected readonly list = signal<InactiveCustomer[]>([]);
  protected readonly loading = signal(true);
  protected readonly isSeller = computed(() => this.auth.currentUser()?.role === Role.VENDEDOR);

  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) return this.list();
    return this.list().filter((c) =>
      [c.storeName, c.ownerName, c.sellerName, c.address].some((v) => v?.toLowerCase().includes(q)),
    );
  });
  protected readonly never = computed(() => this.list().filter((c) => !c.lastOrderAt).length);
  protected readonly debt = computed(() => this.list().reduce((s, c) => s + c.currentDebt, 0));
  /** One usual order from each of these stores: what a round of calls can win back. */
  protected readonly atRisk = computed(() => this.list().reduce((s, c) => s + c.avgTicket, 0));

  protected readonly exportSource = (): Observable<ExportRequest> =>
    of({
      title: 'Tiendas inactivas',
      subtitle: `Sin comprar hace ${this.days()} días o más`,
      columns: [
        { label: 'Tienda' },
        { label: 'Propietario' },
        { label: 'Teléfono' },
        { label: 'Vendedor' },
        { label: 'Última compra', type: 'date' },
        { label: 'Días', type: 'number' },
        { label: 'Pedidos', type: 'number' },
        { label: 'Ticket promedio', type: 'money' },
        { label: 'Saldo', type: 'money' },
      ],
      rows: this.filtered().map((c) => [
        c.storeName,
        c.ownerName ?? null,
        c.phone ?? null,
        c.sellerName ?? null,
        c.lastOrderAt ? c.lastOrderAt.slice(0, 10) : null,
        c.daysInactive,
        c.orders,
        c.avgTicket,
        c.currentDebt,
      ]),
    });

  constructor() {
    this.load();
  }

  protected setDays(d: number): void {
    this.days.set(d);
    this.load();
  }

  protected wa(c: InactiveCustomer): string | null {
    const phone = waPhone(c.phone);
    if (!phone) return null;
    const who = c.ownerName ? c.ownerName.split(' ')[0] : 'don/doña';
    return whatsappUrl(
      phone,
      `Hola ${who}, le saluda SurtiVentas. Hace rato no le surtimos en ${c.storeName}. ` +
        '¿Le tomo el pedido de esta semana? Tenemos promociones vigentes.',
    );
  }

  protected newOrder(c: InactiveCustomer): void {
    this.router.navigate(['/app/orders'], { queryParams: { nuevo: 1, tienda: c.customerId } });
  }

  private load(): void {
    this.loading.set(true);
    this.reports.inactive(this.days()).subscribe({
      next: (l) => {
        this.list.set(l);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
