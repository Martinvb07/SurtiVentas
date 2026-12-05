import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { catchError, debounceTime, forkJoin, map, of, switchMap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { Role } from '../../../core/auth/models/role.enum';
import { ThemeService } from '../../../core/ui/theme.service';
import { CatalogService } from '../../../features/catalog/catalog.service';
import { CustomersService } from '../../../features/customers/customers.service';
import { SuppliersService } from '../../../features/suppliers/suppliers.service';
import { NAV_SECTIONS, isNavGroup } from '../../layout/sidebar/nav-config';

export interface PaletteItem {
  id: string;
  group: string;
  icon: string;
  label: string;
  hint?: string;
  keywords?: string;
  run: () => void;
}

/** Accent- and case-insensitive text for matching ("Órdenes" ~ "ordenes"). */
function norm(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

/**
 * Ctrl+K command palette: jump to any screen, start common actions ("Nuevo
 * pedido"), and search customers, products and suppliers live — all from the
 * keyboard (↑ ↓ to move, Enter to open, Esc to close).
 */
@Component({
  selector: 'sv-command-palette',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './command-palette.html',
})
export class CommandPalette {
  private readonly ref = inject(MatDialogRef<CommandPalette>);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly theme = inject(ThemeService);
  private readonly customers = inject(CustomersService);
  private readonly catalog = inject(CatalogService);
  private readonly suppliers = inject(SuppliersService);

  private readonly input = viewChild.required<ElementRef<HTMLInputElement>>('input');
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');

  protected readonly query = signal('');
  protected readonly active = signal(0);

  private readonly role = computed(() => this.auth.currentUser()?.role);

  private readonly staticItems = computed<PaletteItem[]>(() => {
    const role = this.role();
    if (!role) return [];
    const go = (route: string) => () => this.go(route);
    const items: PaletteItem[] = [];
    const can = (...roles: Role[]) => roles.includes(role);

    if (can(Role.ADMINISTRADOR, Role.VENDEDOR)) {
      items.push({ id: 'a-order', group: 'Acciones', icon: 'add_shopping_cart', label: 'Nuevo pedido', keywords: 'crear venta tomar', run: () => this.go('/app/orders', { nuevo: 1 }) });
    }
    if (can(Role.ADMINISTRADOR)) {
      items.push(
        { id: 'a-product', group: 'Acciones', icon: 'add_box', label: 'Nuevo producto', keywords: 'crear inventario', run: () => this.go('/app/catalog/products', { nuevo: 1 }) },
        { id: 'a-customer', group: 'Acciones', icon: 'add_business', label: 'Nuevo cliente', keywords: 'crear tienda', run: () => this.go('/app/customers', { nuevo: 1 }) },
        { id: 'a-po', group: 'Acciones', icon: 'post_add', label: 'Nueva orden de compra', keywords: 'crear proveedor comprar', run: () => this.go('/app/purchase-orders', { nuevo: 1 }) },
        { id: 'a-supplier', group: 'Acciones', icon: 'domain_add', label: 'Nuevo proveedor', keywords: 'crear', run: () => this.go('/app/suppliers', { nuevo: 1 }) },
      );
    }
    if (can(Role.FACTURADOR)) {
      items.push({ id: 'a-bill', group: 'Acciones', icon: 'point_of_sale', label: 'Facturar pedidos entregados', keywords: 'factura', run: go('/app/billing/billable') });
    }

    const seen = new Set<string>();
    for (const section of NAV_SECTIONS) {
      for (const entry of section.entries) {
        if (!entry.roles.includes(role)) continue;
        const leaves = isNavGroup(entry) ? entry.items.filter((i) => i.roles.includes(role)) : [entry];
        for (const leaf of leaves) {
          if (seen.has(leaf.route)) continue;
          seen.add(leaf.route);
          items.push({
            id: 'p-' + leaf.route,
            group: 'Ir a',
            icon: leaf.icon,
            label: leaf.label,
            hint: section.label,
            keywords: section.label + (isNavGroup(entry) ? ' ' + entry.label : ''),
            run: go(leaf.route),
          });
        }
      }
    }

    items.push(
      {
        id: 's-theme',
        group: 'Preferencias',
        icon: this.theme.isDark() ? 'light_mode' : 'dark_mode',
        label: this.theme.isDark() ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro',
        keywords: 'tema oscuro claro noche dark',
        run: () => {
          this.theme.toggle();
          this.ref.close();
        },
      },
      {
        id: 's-keys',
        group: 'Preferencias',
        icon: 'keyboard',
        label: 'Ver atajos de teclado',
        keywords: 'ayuda teclas shortcuts',
        run: () => this.ref.close('shortcuts'),
      },
    );
    return items;
  });

  /** Live results from the server for 2+ characters. */
  private readonly remote = toSignal(
    toObservable(this.query).pipe(
      debounceTime(220),
      switchMap((q) => {
        const term = q.trim();
        const role = this.role();
        if (term.length < 2 || !role) return of<PaletteItem[]>([]);
        const page = { page: 0, size: 4, search: term, active: true };
        const none = of<PaletteItem[]>([]);
        const safe = <T>(o: import('rxjs').Observable<T[]>) => o.pipe(catchError(() => of<T[]>([])));

        const customers$ = [Role.ADMINISTRADOR, Role.VENDEDOR, Role.FACTURADOR].includes(role)
          ? safe(
              this.customers.search(page).pipe(
                map((p) =>
                  p.content.map<PaletteItem>((c) => ({
                    id: 'c-' + c.id,
                    group: 'Clientes',
                    icon: 'storefront',
                    label: c.storeName,
                    hint: c.ownerName,
                    run: () => this.go('/app/customers', { buscar: c.storeName }),
                  })),
                ),
              ),
            )
          : none;
        const products$ = [Role.ADMINISTRADOR, Role.VENDEDOR, Role.BODEGUERO].includes(role)
          ? safe(
              this.catalog.searchProducts(page).pipe(
                map((p) =>
                  p.content.map<PaletteItem>((x) => ({
                    id: 'pr-' + x.id,
                    group: 'Productos',
                    icon: 'category',
                    label: x.name,
                    hint: `${x.sku} · stock ${x.stock}`,
                    run: () => this.go('/app/catalog/products', { buscar: x.sku }),
                  })),
                ),
              ),
            )
          : none;
        const suppliers$ = [Role.ADMINISTRADOR, Role.FACTURADOR].includes(role)
          ? safe(
              this.suppliers.search(page).pipe(
                map((p) =>
                  p.content.map<PaletteItem>((s) => ({
                    id: 's-' + s.id,
                    group: 'Proveedores',
                    icon: 'local_shipping',
                    label: s.name,
                    run: () => this.go('/app/suppliers', { buscar: s.name }),
                  })),
                ),
              ),
            )
          : none;
        return forkJoin([customers$, products$, suppliers$]).pipe(map((groups) => groups.flat()));
      }),
    ),
    { initialValue: [] as PaletteItem[] },
  );

  protected readonly results = computed<PaletteItem[]>(() => {
    const q = norm(this.query().trim());
    const local = q
      ? this.staticItems().filter((i) => norm(`${i.label} ${i.keywords ?? ''} ${i.hint ?? ''}`).includes(q))
      : this.staticItems();
    return [...local, ...(q ? this.remote() : [])];
  });

  /** Results grouped for display, keeping a flat index for keyboard focus. */
  protected readonly grouped = computed(() => {
    const groups: { name: string; items: { item: PaletteItem; index: number }[] }[] = [];
    this.results().forEach((item, index) => {
      let g = groups.find((x) => x.name === item.group);
      if (!g) groups.push((g = { name: item.group, items: [] }));
      g.items.push({ item, index });
    });
    return groups;
  });

  protected onInput(value: string): void {
    this.query.set(value);
    this.active.set(0);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const count = this.results().length;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.move(count ? (this.active() + 1) % count : 0);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.move(count ? (this.active() - 1 + count) % count : 0);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this.results()[this.active()]?.run();
    }
  }

  protected highlight(label: string): { before: string; match: string; after: string } {
    const q = norm(this.query().trim());
    const i = q ? norm(label).indexOf(q) : -1;
    if (i < 0) return { before: label, match: '', after: '' };
    return { before: label.slice(0, i), match: label.slice(i, i + q.length), after: label.slice(i + q.length) };
  }

  protected setActive(index: number): void {
    this.active.set(index);
  }

  private move(index: number): void {
    this.active.set(index);
    queueMicrotask(() =>
      this.list()?.nativeElement.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' }),
    );
  }

  private go(route: string, queryParams?: Record<string, unknown>): void {
    this.ref.close();
    void this.router.navigate([route], { queryParams });
  }
}
