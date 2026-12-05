import { Routes } from '@angular/router';
import { Role } from '../../core/auth/models/role.enum';
import { roleGuard } from '../../core/auth/role.guard';

export const LOGISTICS_ROUTES: Routes = [
  {
    path: 'warehouse',
    loadComponent: () => import('./warehouse-kanban/warehouse-kanban').then((m) => m.WarehouseKanban),
    canActivate: [roleGuard([Role.ADMINISTRADOR, Role.BODEGUERO])],
  },
  {
    path: 'deliveries',
    loadComponent: () => import('./driver-deliveries/driver-deliveries').then((m) => m.DriverDeliveries),
    canActivate: [roleGuard([Role.ADMINISTRADOR, Role.CONDUCTOR])],
  },
  {
    path: 'cash',
    loadComponent: () => import('./cash-close/cash-close').then((m) => m.CashClosePage),
    canActivate: [roleGuard([Role.ADMINISTRADOR, Role.CONDUCTOR])],
  },
  {
    path: 'cash-closes',
    loadComponent: () => import('./cash-closes-admin/cash-closes-admin').then((m) => m.CashClosesAdmin),
    canActivate: [roleGuard([Role.ADMINISTRADOR, Role.FACTURADOR])],
  },
  {
    path: 'route',
    loadComponent: () => import('./seller-route/seller-route').then((m) => m.SellerRoute),
    canActivate: [roleGuard([Role.ADMINISTRADOR, Role.VENDEDOR])],
  },
  {
    path: 'map',
    loadComponent: () => import('./driver-map/driver-map').then((m) => m.DriverMap),
    canActivate: [roleGuard([Role.ADMINISTRADOR, Role.CONDUCTOR])],
  },
];
