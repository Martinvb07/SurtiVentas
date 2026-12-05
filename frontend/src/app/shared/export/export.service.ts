import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';

export type ExportCell = string | number | null;

export interface ExportColumn {
  label: string;
  type?: 'text' | 'money' | 'number' | 'date';
}

/** A list exactly as the user filtered it, ready for Excel or PDF. */
export interface ExportRequest {
  title: string;
  subtitle?: string | null;
  columns: ExportColumn[];
  rows: ExportCell[][];
  totals?: ExportCell[] | null;
}

export type ExportKind = 'xlsx' | 'pdf';

/** Saves a Blob with a file name, in the browser and in the desktop app. */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function slug(text: string): string {
  return (
    text
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .toLowerCase() || 'surtiventas'
  );
}

@Injectable({ providedIn: 'root' })
export class ExportService {
  private readonly http = inject(HttpClient);

  file(kind: ExportKind, req: ExportRequest): Observable<Blob> {
    return this.http.post(`${environment.apiUrl}/exports/${kind}`, req, { responseType: 'blob' });
  }

  download(kind: ExportKind, req: ExportRequest): Observable<void> {
    return this.file(kind, req).pipe(map((blob) => saveBlob(blob, `${slug(req.title)}.${kind}`)));
  }
}
