import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { Role } from '../../../core/auth/models/role.enum';
import { persistedSignal } from '../../../shared/ui/persisted/persisted-signal';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { CatalogService } from '../../catalog/catalog.service';
import { Product } from '../../catalog/models/product.model';
import { CustomersService } from '../../customers/customers.service';
import { Customer } from '../../customers/models/customer.model';
import { CustomerPrice, Promotion } from '../pricing.model';
import { PricingService } from '../pricing.service';
import { PromotionDialog } from '../promotion-dialog/promotion-dialog';

type Tab = 'promos' | 'prices';

/** Promotions (volume discounts and combos) and special prices per store. */
@Component({
  selector: 'app-pricing-page',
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
    MatMenuModule,
    MatSlideToggleModule,
    MatTooltipModule,
    EmptyState,
  ],
  templateUrl: './pricing-page.html',
  styleUrl: './pricing-page.scss',
})
export class PricingPage {
  private readonly pricing = inject(PricingService);
  private readonly catalog = inject(CatalogService);
  private readonly customersService = inject(CustomersService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly route = inject(ActivatedRoute);

  protected readonly isAdmin = inject(AuthService).currentUser()?.role === Role.ADMINISTRADOR;
  protected readonly tab = persistedSignal<Tab>('pricing.tab', 'promos');

  protected readonly promotions = signal<Promotion[] | null>(null);
  protected readonly products = signal<Product[]>([]);
  protected readonly customers = signal<Customer[]>([]);
  protected readonly counts = signal<Record<number, number>>({});

  protected readonly customerQuery = signal('');
  protected readonly customerId = signal<number | null>(null);
  protected readonly prices = signal<CustomerPrice[] | null>(null);
  protected newProductId: number | null = null;
  protected newPrice: number | null = null;
  protected readonly savingPrice = signal(false);

  protected readonly runningCount = computed(() => (this.promotions() ?? []).filter((p) => p.running).length);

  protected readonly filteredCustomers = computed(() => {
    const q = this.customerQuery().trim().toLowerCase();
    const counts = this.counts();
    return this.customers()
      .filter((c) => !q || c.storeName.toLowerCase().includes(q) || (c.ownerName ?? '').toLowerCase().includes(q))
      .sort((a, b) => (counts[b.id] ?? 0) - (counts[a.id] ?? 0) || a.storeName.localeCompare(b.storeName));
  });

  protected readonly customer = computed(() => this.customers().find((c) => c.id === this.customerId()) ?? null);

  protected readonly selectedProduct = computed(() => this.products().find((p) => p.id === this.newProductIdSig()) ?? null);
  private readonly newProductIdSig = signal<number | null>(null);

  constructor() {
    const t = this.route.snapshot.queryParamMap.get('tab');
    if (t === 'prices' || t === 'promos') this.tab.set(t);
    this.loadPromotions();
    this.catalog.searchProducts({ size: 1000, active: true }).subscribe((p) =>
      this.products.set([...p.content].sort((a, b) => a.name.localeCompare(b.name))),
    );
    this.customersService.search({ size: 1000, active: true }).subscribe((p) => {
      this.customers.set(p.content);
      const fromUrl = Number(this.route.snapshot.queryParamMap.get('customer'));
      if (fromUrl) this.selectCustomer(fromUrl);
    });
    this.pricing.customersWithPrices().subscribe((c) => this.counts.set(c));
  }

  // Promotions -----------------------------------------------------------------

  protected status(p: Promotion): { label: string; tone: string } {
    if (!p.active) return { label: 'Pausada', tone: 'muted' };
    if (p.running) return { label: 'Vigente', tone: 'ok' };
    const today = new Date().toISOString().slice(0, 10);
    if (p.startsOn && p.startsOn > today) return { label: 'Programada', tone: 'info' };
    return { label: 'Vencida', tone: 'muted' };
  }

  protected openPromotion(p: Promotion | null): void {
    this.dialog
      .open(PromotionDialog, {
        data: { promotion: p, products: this.products() },
        width: '600px',
        maxWidth: 'calc(100vw - 16px)',
        autoFocus: false,
      })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.snackBar.open(p ? 'Promoción actualizada' : 'Promoción creada', 'Cerrar', { duration: 2500 });
          this.loadPromotions();
        }
      });
  }

  protected toggle(p: Promotion, value: boolean): void {
    this.pricing.setActive(p.id, value).subscribe((u) =>
      this.promotions.update((list) => (list ?? []).map((x) => (x.id === u.id ? u : x))),
    );
  }

  protected remove(p: Promotion): void {
    if (!confirm(`¿Eliminar la promoción "${p.name}"?`)) return;
    this.pricing.deletePromotion(p.id).subscribe(() => this.loadPromotions());
  }

  private loadPromotions(): void {
    this.pricing.promotions().subscribe((p) => this.promotions.set(p));
  }

  // Special prices -------------------------------------------------------------

  protected selectCustomer(id: number): void {
    this.customerId.set(id);
    this.prices.set(null);
    this.pricing.customerPrices(id).subscribe((p) => this.prices.set(p));
  }

  protected onProduct(id: number | null): void {
    this.newProductId = id;
    this.newProductIdSig.set(id);
    const existing = this.prices()?.find((p) => p.productId === id);
    this.newPrice = existing ? existing.price : null;
  }

  protected addPrice(): void {
    const id = this.customerId();
    if (!id || !this.newProductId || !this.newPrice) return;
    this.savingPrice.set(true);
    this.pricing.setPrice(id, this.newProductId, this.newPrice).subscribe({
      next: (saved) => {
        this.savingPrice.set(false);
        this.prices.update((list) => {
          const rest = (list ?? []).filter((p) => p.productId !== saved.productId);
          return [...rest, saved].sort((a, b) => a.productName.localeCompare(b.productName));
        });
        this.counts.update((c) => ({ ...c, [id]: (this.prices() ?? []).length }));
        this.onProduct(null);
      },
      error: (err) => {
        this.savingPrice.set(false);
        this.snackBar.open(err.error?.message ?? 'No se pudo guardar el precio', 'Cerrar', { duration: 4000 });
      },
    });
  }

  protected editPrice(p: CustomerPrice): void {
    this.onProduct(p.productId);
  }

  protected removePrice(p: CustomerPrice): void {
    const id = this.customerId();
    if (!id) return;
    this.pricing.removePrice(id, p.productId).subscribe(() => {
      this.prices.update((list) => (list ?? []).filter((x) => x.productId !== p.productId));
      this.counts.update((c) => ({ ...c, [id]: (this.prices() ?? []).length }));
    });
  }

  protected pctOff(list: number, price: number | null): number {
    return list && price ? Math.round(((list - price) / list) * 1000) / 10 : 0;
  }
}
