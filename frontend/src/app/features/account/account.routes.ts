import { Routes } from '@angular/router';

export const ACCOUNT_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./account-security').then((m) => m.AccountSecurityPage) },
];
