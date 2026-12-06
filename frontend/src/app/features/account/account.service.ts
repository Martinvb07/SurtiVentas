import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthResponse } from '../../core/auth/models/auth-response.model';

export interface SecurityStatus {
  email: string;
  fullName: string;
  twoFactorEnabled: boolean;
  recoveryCodesLeft: number;
}

@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/account`;

  security(): Observable<SecurityStatus> {
    return this.http.get<SecurityStatus>(`${this.base}/security`);
  }

  changePassword(currentPassword: string, newPassword: string): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.base}/password`, { currentPassword, newPassword });
  }

  setupTwoFactor(): Observable<{ secret: string; otpauthUrl: string }> {
    return this.http.post<{ secret: string; otpauthUrl: string }>(`${this.base}/2fa/setup`, {});
  }

  enableTwoFactor(code: string): Observable<{ codes: string[] }> {
    return this.http.post<{ codes: string[] }>(`${this.base}/2fa/enable`, { code });
  }

  disableTwoFactor(password: string): Observable<void> {
    return this.http.post<void>(`${this.base}/2fa/disable`, { password });
  }
}
