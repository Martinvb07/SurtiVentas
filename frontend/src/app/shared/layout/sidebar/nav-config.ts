import { Role } from '../../../core/auth/models/role.enum';

export interface NavLeaf {
  label: string;
  icon: string;
  route: string;
  roles: Role[];
}

export interface NavGroup {
  label: string;
  icon: string;
  roles: Role[];
  items: NavLeaf[];
}

export type NavEntry = NavLeaf | NavGroup;

export interface NavSection {
  label: string;
  entries: NavEntry[];
}

export function isNavGroup(entry: NavEntry): entry is NavGroup {
  return (entry as NavGroup).items !== undefined;
}

const ALL_ROLES = Object.values(Role);

export const NAV_SECTIONS: NavSection[] = [
  {
    label: 'Gestión',
    entries: [
      { label: 'Mi panel', icon: 'space_dashboard', route: '/app', roles: ALL_ROLES },
    ],
  },
  {
    label: 'Comercial',
    entries: [
      {
        label: 'Pedidos',
        icon: 'shopping_cart',
        route: '/app/orders',
        roles: [Role.ADMINISTRADOR, Role.VENDEDOR],
      },
      {
        label: 'Clientes',
        icon: 'storefront',
        route: '/app/customers',
        roles: [Role.ADMINISTRADOR, Role.VENDEDOR, Role.FACTURADOR],
      },
      {
        label: 'Mi ruta',
        icon: 'map',
        route: '/app/logistics/route',
        roles: [Role.VENDEDOR],
      },
      {
        label: 'Cartera por edades',
        icon: 'stacked_bar_chart',
        route: '/app/billing/aging',
        roles: [Role.VENDEDOR],
      },
      {
        label: 'Mis comisiones',
        icon: 'paid',
        route: '/app/commissions/me',
        roles: [Role.VENDEDOR],
      },
      {
        label: 'Precios y promociones',
        icon: 'local_offer',
        route: '/app/pricing',
        roles: [Role.ADMINISTRADOR, Role.VENDEDOR],
      },
      {
        label: 'Tiendas inactivas',
        icon: 'person_off',
        route: '/app/reports/inactive',
        roles: [Role.ADMINISTRADOR, Role.VENDEDOR],
      },
      {
        label: 'Mapa de tiendas',
        icon: 'map',
        route: '/app/logistics/route',
        roles: [Role.ADMINISTRADOR],
      },
    ],
  },
  {
    label: 'Logística',
    entries: [
      {
        label: 'Alistamiento',
        icon: 'inventory',
        route: '/app/logistics/warehouse',
        roles: [Role.ADMINISTRADOR, Role.BODEGUERO],
      },
      {
        label: 'Mis entregas',
        icon: 'directions_car',
        route: '/app/logistics/deliveries',
        roles: [Role.CONDUCTOR],
      },
      {
        label: 'Ruta del día',
        icon: 'route',
        route: '/app/logistics/map',
        roles: [Role.CONDUCTOR],
      },
      {
        label: 'Rutas de entrega',
        icon: 'route',
        route: '/app/logistics/map',
        roles: [Role.ADMINISTRADOR],
      },
      {
        label: 'Mi caja',
        icon: 'account_balance_wallet',
        route: '/app/logistics/cash',
        roles: [Role.CONDUCTOR],
      },
    ],
  },
  {
    label: 'Facturación',
    entries: [
      {
        label: 'Por facturar',
        icon: 'point_of_sale',
        route: '/app/billing/billable',
        roles: [Role.FACTURADOR],
      },
      {
        label: 'Cartera y facturas',
        icon: 'account_balance_wallet',
        route: '/app/billing/invoices',
        roles: [Role.ADMINISTRADOR, Role.FACTURADOR],
      },
      {
        label: 'Cartera por edades',
        icon: 'stacked_bar_chart',
        route: '/app/billing/aging',
        roles: [Role.ADMINISTRADOR, Role.FACTURADOR],
      },
      {
        label: 'Cierres de caja',
        icon: 'price_check',
        route: '/app/logistics/cash-closes',
        roles: [Role.ADMINISTRADOR, Role.FACTURADOR],
      },
    ],
  },
  {
    label: 'Reportes',
    entries: [
      {
        label: 'Resumen del día',
        icon: 'today',
        route: '/app/reports/daily',
        roles: [Role.ADMINISTRADOR],
      },
      {
        label: 'Comparativos',
        icon: 'compare_arrows',
        route: '/app/reports/comparison',
        roles: [Role.ADMINISTRADOR],
      },
      {
        label: 'Rentabilidad',
        icon: 'savings',
        route: '/app/reports/profitability',
        roles: [Role.ADMINISTRADOR],
      },
    ],
  },
  {
    label: 'Finanzas',
    entries: [
      {
        label: 'Ingresos',
        icon: 'trending_up',
        route: '/app/finance/income',
        roles: [Role.ADMINISTRADOR],
      },
      {
        label: 'Nómina',
        icon: 'badge',
        route: '/app/payroll/employees',
        roles: [Role.ADMINISTRADOR],
      },
      {
        label: 'Comisiones',
        icon: 'paid',
        route: '/app/commissions/manage',
        roles: [Role.ADMINISTRADOR],
      },
    ],
  },
  {
    label: 'Administración',
    entries: [
      {
        label: 'Usuarios',
        icon: 'manage_accounts',
        route: '/app/users',
        roles: [Role.ADMINISTRADOR],
      },
      {
        label: 'Auditoría',
        icon: 'history',
        route: '/app/system/audit',
        roles: [Role.ADMINISTRADOR],
      },
      {
        label: 'Copias de seguridad',
        icon: 'backup',
        route: '/app/system/backups',
        roles: [Role.ADMINISTRADOR],
      },
    ],
  },
  {
    label: 'Mi tienda',
    entries: [
      {
        label: 'Hacer pedido',
        icon: 'storefront',
        route: '/app/portal/catalog',
        roles: [Role.COMPRADOR],
      },
      {
        label: 'Mis pedidos',
        icon: 'shopping_cart',
        route: '/app/portal/orders',
        roles: [Role.COMPRADOR],
      },
      {
        label: 'Mis facturas',
        icon: 'receipt_long',
        route: '/app/portal/invoices',
        roles: [Role.COMPRADOR],
      },
    ],
  },
  {
    label: 'Catálogo',
    entries: [
      {
        label: 'Inventario',
        icon: 'inventory_2',
        roles: [Role.ADMINISTRADOR, Role.BODEGUERO, Role.VENDEDOR],
        items: [
          {
            label: 'Productos',
            icon: 'category',
            route: '/app/catalog/products',
            roles: [Role.ADMINISTRADOR, Role.BODEGUERO, Role.VENDEDOR],
          },
          {
            label: 'Vencimientos',
            icon: 'event_busy',
            route: '/app/catalog/expiry',
            roles: [Role.ADMINISTRADOR, Role.BODEGUERO],
          },
          {
            label: 'Conteo físico',
            icon: 'fact_check',
            route: '/app/catalog/counts',
            roles: [Role.ADMINISTRADOR, Role.BODEGUERO],
          },
          {
            label: 'Categorías',
            icon: 'sell',
            route: '/app/catalog/categories',
            roles: [Role.ADMINISTRADOR],
          },
          {
            label: 'Unidades de medida',
            icon: 'straighten',
            route: '/app/catalog/units',
            roles: [Role.ADMINISTRADOR],
          },
        ],
      },
      {
        label: 'Compras',
        icon: 'local_shipping',
        roles: [Role.ADMINISTRADOR, Role.FACTURADOR, Role.BODEGUERO],
        items: [
          {
            label: 'Proveedores',
            icon: 'storefront',
            route: '/app/suppliers',
            roles: [Role.ADMINISTRADOR, Role.FACTURADOR],
          },
          {
            label: 'Órdenes de compra',
            icon: 'receipt_long',
            route: '/app/purchase-orders',
            roles: [Role.ADMINISTRADOR, Role.FACTURADOR, Role.BODEGUERO],
          },
          {
            label: 'Compras sugeridas',
            icon: 'auto_awesome',
            route: '/app/replenishment',
            roles: [Role.ADMINISTRADOR, Role.FACTURADOR],
          },
        ],
      },
    ],
  },
];
