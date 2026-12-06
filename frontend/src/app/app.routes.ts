import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  {
    path: 'login',
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.AUTH_ROUTES),
  },
  {
    // Link from the password-recovery email.
    path: 'reset-password',
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.RESET_ROUTES),
  },
  {
    path: 'app',
    canActivate: [authGuard],
    loadChildren: () => import('./app-shell.routes').then((m) => m.APP_ROUTES),
  },
  { path: '**', redirectTo: 'login' },
];
