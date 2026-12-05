import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { Role } from '../../../core/auth/models/role.enum';
import { LayoutService } from '../../../core/ui/layout.service';

interface Tab {
  label: string;
  icon: string;
  route: string;
}

/** The 3–4 screens each role uses most, reachable with the thumb on a phone. */
const TABS: Record<Role, Tab[]> = {
  [Role.ADMINISTRADOR]: [
    { label: 'Inicio', icon: 'space_dashboard', route: '/app' },
    { label: 'Pedidos', icon: 'shopping_cart', route: '/app/orders' },
    { label: 'Clientes', icon: 'storefront', route: '/app/customers' },
    { label: 'Productos', icon: 'category', route: '/app/catalog/products' },
  ],
  [Role.VENDEDOR]: [
    { label: 'Inicio', icon: 'space_dashboard', route: '/app' },
    { label: 'Pedidos', icon: 'shopping_cart', route: '/app/orders' },
    { label: 'Clientes', icon: 'storefront', route: '/app/customers' },
    { label: 'Mi ruta', icon: 'map', route: '/app/logistics/route' },
  ],
  [Role.BODEGUERO]: [
    { label: 'Inicio', icon: 'space_dashboard', route: '/app' },
    { label: 'Alistar', icon: 'inventory', route: '/app/logistics/warehouse' },
    { label: 'Productos', icon: 'category', route: '/app/catalog/products' },
    { label: 'Compras', icon: 'receipt_long', route: '/app/purchase-orders' },
  ],
  [Role.CONDUCTOR]: [
    { label: 'Inicio', icon: 'space_dashboard', route: '/app' },
    { label: 'Entregas', icon: 'directions_car', route: '/app/logistics/deliveries' },
    { label: 'Mapa', icon: 'map', route: '/app/logistics/map' },
    { label: 'Mi caja', icon: 'account_balance_wallet', route: '/app/logistics/cash' },
  ],
  [Role.FACTURADOR]: [
    { label: 'Inicio', icon: 'space_dashboard', route: '/app' },
    { label: 'Facturar', icon: 'point_of_sale', route: '/app/billing/billable' },
    { label: 'Cartera', icon: 'account_balance_wallet', route: '/app/billing/invoices' },
    { label: 'Clientes', icon: 'storefront', route: '/app/customers' },
  ],
  [Role.COMPRADOR]: [
    { label: 'Inicio', icon: 'space_dashboard', route: '/app' },
    { label: 'Pedir', icon: 'storefront', route: '/app/portal/catalog' },
    { label: 'Pedidos', icon: 'shopping_cart', route: '/app/portal/orders' },
    { label: 'Facturas', icon: 'receipt_long', route: '/app/portal/invoices' },
  ],
};

@Component({
  selector: 'app-bottom-nav',
  imports: [MatIconModule, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="bn" aria-label="Navegación principal">
      @for (t of tabs(); track t.route) {
        <a
          class="bn__item"
          [routerLink]="t.route"
          routerLinkActive="is-active"
          [routerLinkActiveOptions]="{ exact: t.route === '/app' }"
          [class.is-active]="t.route === '/app' && onPanel()"
        >
          <span class="bn__pill"><mat-icon>{{ t.icon }}</mat-icon></span>
          <span class="bn__label">{{ t.label }}</span>
        </a>
      }
      <button type="button" class="bn__item" [class.is-active]="layout.drawerOpen()" (click)="layout.toggleDrawer()">
        <span class="bn__pill"><mat-icon>menu</mat-icon></span>
        <span class="bn__label">Más</span>
      </button>
    </nav>
  `,
})
export class BottomNav {
  private readonly auth = inject(AuthService);
  protected readonly layout = inject(LayoutService);
  protected readonly tabs = computed(() => TABS[this.auth.currentUser()?.role ?? Role.COMPRADOR] ?? []);
  protected onPanel(): boolean {
    return location.pathname.startsWith('/app/panel');
  }
}
