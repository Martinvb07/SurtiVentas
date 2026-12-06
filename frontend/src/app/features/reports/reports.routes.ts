import { Routes } from '@angular/router';
import { Role } from '../../core/auth/models/role.enum';
import { roleGuard } from '../../core/auth/role.guard';

export const REPORTS_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'daily' },
  {
    path: 'daily',
    canActivate: [roleGuard([Role.ADMINISTRADOR])],
    loadComponent: () => import('./daily/daily-summary').then((m) => m.DailySummaryPage),
  },
  {
    path: 'comparison',
    canActivate: [roleGuard([Role.ADMINISTRADOR])],
    loadComponent: () => import('./comparison/comparison').then((m) => m.ComparisonPage),
  },
  {
    path: 'profitability',
    canActivate: [roleGuard([Role.ADMINISTRADOR])],
    loadComponent: () => import('./profitability/profitability').then((m) => m.ProfitabilityPage),
  },
  {
    path: 'inactive',
    canActivate: [roleGuard([Role.ADMINISTRADOR, Role.VENDEDOR])],
    loadComponent: () => import('./inactive/inactive-customers').then((m) => m.InactiveCustomersPage),
  },
];
