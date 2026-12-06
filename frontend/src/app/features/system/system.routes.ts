import { Routes } from '@angular/router';
import { Role } from '../../core/auth/models/role.enum';
import { roleGuard } from '../../core/auth/role.guard';

export const SYSTEM_ROUTES: Routes = [
  {
    path: 'audit',
    canActivate: [roleGuard([Role.ADMINISTRADOR])],
    loadComponent: () => import('./audit/audit-log').then((m) => m.AuditLogPage),
  },
  {
    path: 'backups',
    canActivate: [roleGuard([Role.ADMINISTRADOR])],
    loadComponent: () => import('./backups/backups').then((m) => m.BackupsPage),
  },
];
