import { HttpClient } from '@angular/common/http';
import { Injectable, computed, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthResponse, LoginRequest } from './models/auth-response.model';
import { User } from './models/user.model';
import { TokenStorageService } from './token-storage.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly currentUserSignal = signal<User | null>(null);

  readonly currentUser = this.currentUserSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.currentUserSignal() !== null);

  constructor(
    private readonly http: HttpClient,
    private readonly tokenStorage: TokenStorageService,
  ) {
    this.restoreSession();
  }

  restoreSession(): void {
    const user = this.tokenStorage.getUser();
    const accessToken = this.tokenStorage.getAccessToken();
    this.currentUserSignal.set(user && accessToken ? user : null);
  }

  login(request: LoginRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/login`, request).pipe(
      tap((response) => this.applySession(response)),
    );
  }

  /** Second step of the sign-in: the code from the authenticator app, or a recovery code. */
  verifyTwoFactor(challenge: string, code: string): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${environment.apiUrl}/auth/2fa/verify`, { challenge, code })
      .pipe(tap((response) => this.applySession(response)));
  }

  forgotPassword(email: string): Observable<{ emailEnabled: boolean }> {
    return this.http.post<{ emailEnabled: boolean }>(`${environment.apiUrl}/auth/forgot-password`, { email });
  }

  resetPassword(token: string, password: string): Observable<void> {
    return this.http.post<void>(`${environment.apiUrl}/auth/reset-password`, { token, password });
  }

  /** After a password change the server closes every other session and hands this one new tokens. */
  replaceSession(response: AuthResponse): void {
    this.applySession(response);
  }

  refreshToken(): Observable<AuthResponse> {
    const refreshToken = this.tokenStorage.getRefreshToken();
    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/refresh`, { refreshToken }).pipe(
      tap((response) => this.applySession(response)),
    );
  }

  logout(): void {
    const refreshToken = this.tokenStorage.getRefreshToken();
    if (refreshToken) {
      this.http.post(`${environment.apiUrl}/auth/logout`, { refreshToken }).subscribe({
        error: () => undefined,
      });
    }
    this.tokenStorage.clear();
    this.currentUserSignal.set(null);
    clearOfflineApiCache();
  }

  private applySession(response: AuthResponse): void {
    if (!response.accessToken) return;
    this.tokenStorage.setSession(response.accessToken, response.refreshToken, response.user);
    this.currentUserSignal.set(response.user);
  }
}

/**
 * The service worker keeps the last API answers (catalog, route, stores) to
 * work without internet. They belong to whoever was signed in, so they go
 * when the session ends; pending offline orders are kept (separate storage).
 */
function clearOfflineApiCache(): void {
  if (typeof caches === 'undefined') return;
  caches
    .keys()
    .then((names) => Promise.all(names.filter((n) => n.includes(':data:')).map((n) => caches.delete(n))))
    .catch(() => undefined);
}
