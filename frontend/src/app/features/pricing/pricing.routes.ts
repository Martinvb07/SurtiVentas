import { Routes } from '@angular/router';
import { Role } from '../../core/auth/models/role.enum';
import { roleGuard } from '../../core/auth/role.guard';

export const PRICING_ROUTES: Routes = [
  {
    path: '',
    canActivate: [roleGuard([Role.ADMINISTRADOR, Role.VENDEDOR])],
    loadComponent: () => import('./pricing-page/pricing-page').then((m) => m.PricingPage),
  },
];
