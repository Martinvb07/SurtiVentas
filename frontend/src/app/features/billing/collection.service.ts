import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AgingReport, CustomerStatement, Reminder, WhatsappReminder } from './models/collection.model';

/** Cartera por edades and collection reminders. */
@Injectable({ providedIn: 'root' })
export class CollectionService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/collections`;

  aging(sellerId?: number | null): Observable<AgingReport> {
    let params = new HttpParams();
    if (sellerId) params = params.set('sellerId', sellerId);
    return this.http.get<AgingReport>(`${this.api}/aging`, { params });
  }

  settings(): Observable<{ emailEnabled: boolean }> {
    return this.http.get<{ emailEnabled: boolean }>(`${this.api}/settings`);
  }

  statement(customerId: number): Observable<CustomerStatement> {
    return this.http.get<CustomerStatement>(`${this.api}/customers/${customerId}`);
  }

  whatsapp(customerId: number): Observable<WhatsappReminder> {
    return this.http.post<WhatsappReminder>(`${this.api}/customers/${customerId}/whatsapp`, {});
  }

  email(customerId: number): Observable<Reminder> {
    return this.http.post<Reminder>(`${this.api}/customers/${customerId}/email`, {});
  }
}

export function whatsappUrl(phone: string, text: string): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

/**
 * Opens WhatsApp (app or web) on that number with the message ready to send.
 * Returns false when the browser blocked the new tab, so the caller can offer
 * a button (a direct click is never blocked).
 */
export function openWhatsapp(phone: string, text: string): boolean {
  const w = window.open(whatsappUrl(phone, text), '_blank');
  if (w) w.opener = null;
  return !!w;
}

/** "hace 3 días", "hoy", "ayer" for the last-reminder hint. */
export function ago(iso: string | null): string | null {
  if (!iso) return null;
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'hoy';
  if (days === 1) return 'ayer';
  return `hace ${days} días`;
}
