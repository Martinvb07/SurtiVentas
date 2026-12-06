import { Routes } from '@angular/router';
import { BASE_UI } from '../../core/ui/app-ui.providers';

export const AUTH_ROUTES: Routes = [
  {
    path: '',
    providers: BASE_UI,
    loadComponent: () => import('./login/login').then((m) => m.Login),
  },
];

/** /reset-password?token=… from the recovery email: the same screen, on the "new password" step. */
export const RESET_ROUTES: Routes = [
  {
    path: '',
    providers: BASE_UI,
    data: { mode: 'reset' },
    loadComponent: () => import('./login/login').then((m) => m.Login),
  },
];
