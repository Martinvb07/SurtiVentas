import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Page } from '../../core/models/page.model';
import { Invoice } from '../billing/models/invoice.model';
import { Order } from '../orders/models/order.model';
import { CatalogProduct, PortalSummary } from './models/portal.model';
import { Promotion, Quote } from '../pricing/pricing.model';

@Injectable({ providedIn: 'root' })
export class PortalService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/portal`;

  summary(): Observable<PortalSummary> {
    return this.http.get<PortalSummary>(`${this.baseUrl}/summary`);
  }

  orders(page = 0, size = 20): Observable<Page<Order>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<Page<Order>>(`${this.baseUrl}/orders`, { params });
  }

  invoices(page = 0, size = 20): Observable<Page<Invoice>> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<Page<Invoice>>(`${this.baseUrl}/invoices`, { params });
  }

  /** Prices the cart exactly as the order will be charged. */
  quote(lines: { productId: number; quantity: number }[]): Observable<Quote> {
    return this.http.post<Quote>(`${this.baseUrl}/quote`, { lines });
  }

  /** Combos running today. */
  combos(): Observable<Promotion[]> {
    return this.http.get<Promotion[]>(`${this.baseUrl}/combos`);
  }

  invoicePdf(id: number): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/invoices/${id}/pdf`, { responseType: 'blob' });
  }

  catalog(params: { categoryId?: number | null; search?: string; usual?: boolean; page?: number; size?: number }): Observable<Page<CatalogProduct>> {
    let p = new HttpParams().set('page', params.page ?? 0).set('size', params.size ?? 48).set('sort', 'name,asc');
    if (params.categoryId != null) p = p.set('categoryId', params.categoryId);
    if (params.search?.trim()) p = p.set('search', params.search.trim());
    if (params.usual) p = p.set('usual', true);
    return this.http.get<Page<CatalogProduct>>(`${this.baseUrl}/catalog`, { params: p });
  }

  placeOrder(lines: { productId: number; quantity: number }[], clientRequestId: string): Observable<Order> {
    return this.http.post<Order>(`${this.baseUrl}/orders`, { lines, clientRequestId });
  }

  cancelOrder(id: number): Observable<Order> {
    return this.http.post<Order>(`${this.baseUrl}/orders/${id}/cancel`, {});
  }

  repeatLastOrder(): Observable<Order> {
    return this.http.post<Order>(`${this.baseUrl}/orders/repeat-last`, {});
  }
}
