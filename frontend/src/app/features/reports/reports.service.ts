import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ComparePeriod,
  ComparisonReport,
  DailySummary,
  InactiveCustomer,
  ProfitGroup,
  ProfitabilityReport,
  RankingRow,
} from './models/report.model';

@Injectable({ providedIn: 'root' })
export class ReportsService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/analytics`;

  profitability(from: string, to: string, groupBy: ProfitGroup): Observable<ProfitabilityReport> {
    const params = new HttpParams().set('from', from).set('to', to).set('groupBy', groupBy);
    return this.http.get<ProfitabilityReport>(`${this.base}/profitability`, { params });
  }

  comparison(period: ComparePeriod): Observable<ComparisonReport> {
    return this.http.get<ComparisonReport>(`${this.base}/comparison`, { params: { period } });
  }

  inactive(days: number): Observable<InactiveCustomer[]> {
    return this.http.get<InactiveCustomer[]>(`${this.base}/inactive-customers`, { params: { days } });
  }

  ranking(month?: string): Observable<RankingRow[]> {
    const params = month ? new HttpParams().set('month', month) : undefined;
    return this.http.get<RankingRow[]>(`${this.base}/ranking`, { params });
  }

  daily(date?: string): Observable<DailySummary> {
    const params = date ? new HttpParams().set('date', date) : undefined;
    return this.http.get<DailySummary>(`${this.base}/daily-summary`, { params });
  }

  sendDaily(): Observable<{ emailed: number; emailEnabled: boolean }> {
    return this.http.post<{ emailed: number; emailEnabled: boolean }>(`${this.base}/daily-summary/send`, {});
  }
}
