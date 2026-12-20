import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { AiReportService } from './ai-report.service';

describe('AiReportService', () => {
  let service: AiReportService;
  let http: HttpTestingController;
  const base = `${environment.apiUrl}/admin/ai-reports`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AiReportService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists open reports by default, or the status asked for', () => {
    service.list().subscribe();
    http.expectOne(`${base}?status=OPEN`).flush([]);
    service.list('ALL').subscribe();
    http.expectOne(`${base}?status=ALL`).flush([]);
  });

  it('publishes the open count', () => {
    service.loadSummary().subscribe();
    http.expectOne(`${base}/summary`).flush({ open: 4 });
    expect(service.summary()).toEqual({ open: 4 });
  });

  it('resolves with the outcome', () => {
    service.resolve(7, 'DISMISSED').subscribe();
    const req = http.expectOne(`${base}/7/resolve`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ outcome: 'DISMISSED' });
    req.flush({});
  });
});
