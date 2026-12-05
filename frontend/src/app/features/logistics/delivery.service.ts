import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CashClose,
  CashCloseStatus,
  CompleteDelivery,
  DeliveryProof,
  DeliveryResult,
  DeliveryStop,
  OpenCash,
} from './models/delivery.model';

/** Delivery at the door (collection + proof) and the driver's daily cash close. */
@Injectable({ providedIn: 'root' })
export class DeliveryService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  myStops(): Observable<DeliveryStop[]> {
    return this.http.get<DeliveryStop[]>(`${this.api}/deliveries/mine`);
  }

  complete(orderId: number, d: CompleteDelivery): Observable<DeliveryResult> {
    const form = new FormData();
    const put = (k: string, v: unknown) => {
      if (v !== undefined && v !== null && v !== '') form.append(k, String(v));
    };
    put('receivedByName', d.receivedByName);
    put('latitude', d.latitude);
    put('longitude', d.longitude);
    put('accuracyMeters', d.accuracyMeters);
    put('note', d.note);
    put('paymentAmount', d.paymentAmount);
    put('paymentMethod', d.paymentMethod);
    put('paymentReference', d.paymentReference);
    if (d.photo) form.append('photo', d.photo, 'entrega.jpg');
    if (d.signature) form.append('signature', d.signature, 'firma.png');
    return this.http.post<DeliveryResult>(`${this.api}/deliveries/${orderId}/complete`, form);
  }

  proof(orderId: number): Observable<DeliveryProof> {
    return this.http.get<DeliveryProof>(`${this.api}/deliveries/${orderId}/proof`);
  }

  proofImage(orderId: number, kind: 'photo' | 'signature'): Observable<Blob> {
    return this.http.get(`${this.api}/deliveries/${orderId}/proof/${kind}`, { responseType: 'blob' });
  }

  openCash(): Observable<OpenCash> {
    return this.http.get<OpenCash>(`${this.api}/cash-closes/open`);
  }

  closeCash(declaredCash: number, note: string | null): Observable<CashClose> {
    return this.http.post<CashClose>(`${this.api}/cash-closes`, { declaredCash, note });
  }

  closes(filter: { status?: CashCloseStatus | null; driverId?: number | null; from?: string; to?: string } = {}): Observable<CashClose[]> {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(filter)) if (v !== null && v !== undefined && v !== '') params = params.set(k, String(v));
    return this.http.get<CashClose[]>(`${this.api}/cash-closes`, { params });
  }

  close(id: number): Observable<CashClose> {
    return this.http.get<CashClose>(`${this.api}/cash-closes/${id}`);
  }

  receive(id: number, note: string | null): Observable<CashClose> {
    return this.http.post<CashClose>(`${this.api}/cash-closes/${id}/receive`, { note });
  }
}
