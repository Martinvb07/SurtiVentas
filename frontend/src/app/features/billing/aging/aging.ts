import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Observable, map, of } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { Role } from '../../../core/auth/models/role.enum';
import { ExportMenu } from '../../../shared/export/export-menu';
import { ExportRequest } from '../../../shared/export/export.service';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { UserAccount } from '../../users/models/user-account.model';
import { UsersService } from '../../users/users.service';
import { CollectionService, ago, openWhatsapp, whatsappUrl } from '../collection.service';
import { AgingCustomer, AgingReport, BUCKETS, BucketKey, bucketOfDays } from '../models/collection.model';
import { StatementDialog } from './statement-dialog';

/**
 * Cartera por edades: how much each store owes and how old that debt is,
 * with one-tap WhatsApp / email reminders.
 */
@Component({
  selector: 'app-aging',
  imports: [
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTooltipModule,
    ExportMenu,
    EmptyState,
  ],
  templateUrl: './aging.html',
  styleUrl: './aging.scss',
})
export class Aging {
  private readonly collections = inject(CollectionService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly users = inject(UsersService);
  private readonly auth = inject(AuthService);

  protected readonly buckets = BUCKETS;
  protected readonly ago = ago;
  protected readonly isSeller = this.auth.currentUser()?.role === Role.VENDEDOR;

  protected readonly report = signal<AgingReport | null>(null);
  protected readonly emailEnabled = signal(false);
  protected readonly sellers = signal<UserAccount[]>([]);
  protected readonly sellerId = signal<number | null>(null);
  protected readonly bucket = signal<BucketKey | null>(null);
  protected readonly query = signal('');
  protected readonly sending = signal<number | null>(null);

  protected readonly overdue = computed(() => {
    const t = this.report()?.totals;
    return t ? t.total - t.current : 0;
  });

  protected readonly overduePct = computed(() => {
    const t = this.report()?.totals;
    return t && t.total ? (this.overdue() / t.total) * 100 : 0;
  });

  protected readonly rows = computed(() => {
    const q = this.query().trim().toLowerCase();
    const b = this.bucket();
    return (this.report()?.customers ?? []).filter(
      (c) =>
        (!b || c.buckets[b] > 0) &&
        (!q ||
          c.storeName.toLowerCase().includes(q) ||
          (c.ownerName ?? '').toLowerCase().includes(q) ||
          (c.sellerName ?? '').toLowerCase().includes(q)),
    );
  });

  constructor() {
    this.collections.settings().subscribe((s) => this.emailEnabled.set(s.emailEnabled));
    if (!this.isSeller) {
      this.users.list().subscribe((u) => this.sellers.set(u.filter((x) => x.role === Role.VENDEDOR && x.active)));
    }
    this.load();
  }

  protected load(): void {
    this.collections.aging(this.sellerId()).subscribe((r) => this.report.set(r));
  }

  protected onSeller(id: number | null): void {
    this.sellerId.set(id);
    this.load();
  }

  protected toggleBucket(key: BucketKey): void {
    this.bucket.update((b) => (b === key ? null : key));
  }

  protected pct(value: number, total: number): number {
    return total ? (value / total) * 100 : 0;
  }

  protected color(days: number): string {
    return BUCKETS.find((b) => b.key === bucketOfDays(days))!.color;
  }

  protected open(c: AgingCustomer): void {
    this.dialog
      .open(StatementDialog, {
        data: { customerId: c.customerId, emailEnabled: this.emailEnabled() },
        width: '720px',
        maxWidth: 'calc(100vw - 16px)',
        autoFocus: false,
      })
      .afterClosed()
      .subscribe((changed) => changed && this.load());
  }

  protected whatsapp(c: AgingCustomer, ev: Event): void {
    ev.stopPropagation();
    this.sending.set(c.customerId);
    this.collections.whatsapp(c.customerId).subscribe({
      next: (w) => {
        this.sending.set(null);
        if (!openWhatsapp(w.phone, w.text)) {
          this.snackBar
            .open('Tu navegador bloqueó la ventana.', 'Abrir WhatsApp', { duration: 10000 })
            .onAction()
            .subscribe(() => window.open(whatsappUrl(w.phone, w.text), '_blank'));
        }
        this.load();
      },
      error: (err) => {
        this.sending.set(null);
        this.snackBar.open(err.error?.message ?? 'No se pudo preparar el mensaje', 'Cerrar', { duration: 5000 });
      },
    });
  }

  protected email(c: AgingCustomer, ev: Event): void {
    ev.stopPropagation();
    this.sending.set(c.customerId);
    this.collections.email(c.customerId).subscribe({
      next: (r) => {
        this.sending.set(null);
        this.snackBar.open(`Estado de cuenta enviado a ${r.recipient}`, 'Cerrar', { duration: 3500 });
        this.load();
      },
      error: (err) => {
        this.sending.set(null);
        this.snackBar.open(err.error?.message ?? 'No se pudo enviar el correo', 'Cerrar', { duration: 5000 });
      },
    });
  }

  /** "Exportar": the stores currently shown, one column per age bucket. */
  protected readonly exportSource = (): Observable<ExportRequest> => {
    const rows = this.rows();
    const t = this.report()?.totals;
    const sum = (k: BucketKey) => rows.reduce((s, c) => s + c.buckets[k], 0);
    const label = this.bucket() ? BUCKETS.find((b) => b.key === this.bucket())!.label : null;
    return of({
      title: 'Cartera por edades',
      subtitle: label ? `Solo tiendas con deuda de ${label.toLowerCase()}` : 'Todas las tiendas con saldo',
      columns: [
        { label: 'Tienda', type: 'text' as const },
        { label: 'Propietario', type: 'text' as const },
        { label: 'Vendedor', type: 'text' as const },
        { label: 'Facturas', type: 'number' as const },
        { label: 'Días mora', type: 'number' as const },
        ...BUCKETS.map((b) => ({ label: b.label, type: 'money' as const })),
        { label: 'Total', type: 'money' as const },
      ],
      rows: rows.map((c) => [
        c.storeName,
        c.ownerName ?? '',
        c.sellerName ?? '',
        c.openInvoices,
        c.maxDaysOverdue,
        ...BUCKETS.map((b) => c.buckets[b.key]),
        c.buckets.total,
      ]),
      totals: t
        ? ['Total', '', '', rows.reduce((s, c) => s + c.openInvoices, 0), '', ...BUCKETS.map((b) => sum(b.key)), rows.reduce((s, c) => s + c.buckets.total, 0)]
        : undefined,
    }).pipe(map((r) => r as ExportRequest));
  };
}
