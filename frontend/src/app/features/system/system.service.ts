import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Page } from '../../core/models/page.model';

export interface AuditEntry {
  id: number;
  createdAt: string;
  userId?: number;
  userName?: string;
  userEmail?: string;
  userRole?: string;
  action: string;
  entity?: string;
  entityId?: string;
  description?: string;
  method?: string;
  path?: string;
  ip?: string;
  details?: string;
}

export interface AuditFilters {
  q?: string;
  userId?: number | null;
  entity?: string | null;
  action?: string | null;
  from?: string | null;
  to?: string | null;
}

export interface BackupFile {
  name: string;
  size: number;
  createdAt: string;
  kind: string;
}

export interface BackupStatus {
  available: boolean;
  pending: boolean;
  stale: boolean;
  hoursSinceLast?: number;
  maxAgeHours: number;
  lastError?: string;
  totalSize: number;
  last?: BackupFile;
  files: BackupFile[];
}

@Injectable({ providedIn: 'root' })
export class SystemService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  audit(filters: AuditFilters, page = 0, size = 50): Observable<Page<AuditEntry>> {
    let params = new HttpParams().set('page', page).set('size', size);
    for (const [k, v] of Object.entries(filters)) {
      if (v !== null && v !== undefined && v !== '') params = params.set(k, String(v));
    }
    return this.http.get<Page<AuditEntry>>(`${this.api}/audit`, { params });
  }

  auditEntities(): Observable<string[]> {
    return this.http.get<string[]>(`${this.api}/audit/entities`);
  }

  backups(): Observable<BackupStatus> {
    return this.http.get<BackupStatus>(`${this.api}/backups`);
  }

  runBackup(): Observable<void> {
    return this.http.post<void>(`${this.api}/backups/run`, {});
  }

  downloadBackup(name: string): Observable<Blob> {
    return this.http.get(`${this.api}/backups/${encodeURIComponent(name)}`, { responseType: 'blob' });
  }
}
