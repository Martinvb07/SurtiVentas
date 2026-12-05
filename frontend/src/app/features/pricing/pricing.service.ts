import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CustomerPrice, Promotion, PromotionRequest, Quote, QuoteRequest } from './pricing.model';

/** Promotions, special prices per store and order quotes. */
@Injectable({ providedIn: 'root' })
export class PricingService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/pricing`;

  quote(request: QuoteRequest): Observable<Quote> {
    return this.http.post<Quote>(`${this.api}/quote`, request);
  }

  promotions(running = false): Observable<Promotion[]> {
    return this.http.get<Promotion[]>(`${this.api}/promotions`, { params: new HttpParams().set('running', running) });
  }

  createPromotion(request: PromotionRequest): Observable<Promotion> {
    return this.http.post<Promotion>(`${this.api}/promotions`, request);
  }

  updatePromotion(id: number, request: PromotionRequest): Observable<Promotion> {
    return this.http.put<Promotion>(`${this.api}/promotions/${id}`, request);
  }

  setActive(id: number, value: boolean): Observable<Promotion> {
    return this.http.patch<Promotion>(`${this.api}/promotions/${id}/active`, null, {
      params: new HttpParams().set('value', value),
    });
  }

  deletePromotion(id: number): Observable<void> {
    return this.http.delete<void>(`${this.api}/promotions/${id}`);
  }

  /** customerId → number of special prices. */
  customersWithPrices(): Observable<Record<number, number>> {
    return this.http.get<Record<number, number>>(`${this.api}/customers`);
  }

  customerPrices(customerId: number): Observable<CustomerPrice[]> {
    return this.http.get<CustomerPrice[]>(`${this.api}/customers/${customerId}/prices`);
  }

  setPrice(customerId: number, productId: number, price: number): Observable<CustomerPrice> {
    return this.http.put<CustomerPrice>(`${this.api}/customers/${customerId}/prices`, { productId, price });
  }

  removePrice(customerId: number, productId: number): Observable<void> {
    return this.http.delete<void>(`${this.api}/customers/${customerId}/prices/${productId}`);
  }
}
