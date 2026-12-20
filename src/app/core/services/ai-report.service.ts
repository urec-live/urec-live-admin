import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AiReport, AiReportFilter, AiReportSummary } from '../models/ai-report.model';

/** Staff review of reported AI answers (`/api/admin/ai-reports`). */
@Injectable({ providedIn: 'root' })
export class AiReportService {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/admin/ai-reports`;

  /** Latest open count, shared by the AI answers page and its tab on Chat Reports. */
  readonly summary = signal<AiReportSummary | null>(null);

  list(status: AiReportFilter = 'OPEN'): Observable<AiReport[]> {
    return this.http.get<AiReport[]>(this.base, { params: new HttpParams().set('status', status) });
  }

  /** Fetches the open count and publishes it to {@link summary}. */
  loadSummary(): Observable<AiReportSummary> {
    return this.http.get<AiReportSummary>(`${this.base}/summary`).pipe(tap((summary) => this.summary.set(summary)));
  }

  /** Closes an open report: ACTIONED (staff did something about it) or DISMISSED (nothing needed). */
  resolve(id: number, outcome: 'ACTIONED' | 'DISMISSED'): Observable<AiReport> {
    return this.http.post<AiReport>(`${this.base}/${id}/resolve`, { outcome });
  }
}
