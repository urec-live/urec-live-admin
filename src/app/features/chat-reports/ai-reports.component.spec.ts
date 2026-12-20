import { ComponentFixture, TestBed, discardPeriodicTasks, fakeAsync, tick } from '@angular/core/testing';
import { WritableSignal, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { AiReportService } from '../../core/services/ai-report.service';
import { CHAT_REPORT_POLL_MS } from '../../core/services/chat-report-store.service';
import { AiReport, AiReportSummary } from '../../core/models/ai-report.model';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { AiReportsComponent } from './ai-reports.component';

function report(overrides: Partial<AiReport> = {}): AiReport {
  return {
    id: 1,
    source: 'ASSISTANT',
    reporterUsername: 'bob',
    guest: false,
    reason: 'INAPPROPRIATE',
    note: 'Unsafe advice',
    prompt: 'How heavy should I deadlift?',
    content: 'Lift whatever, form doesn\'t matter.',
    status: 'OPEN',
    reportedAt: '2026-12-19T10:00:00Z',
    resolvedAt: null,
    resolvedBy: null,
    ...overrides,
  };
}

/** An AI tab answer from a member, one from a guest, and a Matt report, oldest first. */
function reports(): AiReport[] {
  return [
    report(),
    report({ id: 2, reporterUsername: null, guest: true, reason: 'OTHER', note: null, prompt: 'Gym hours?', content: 'Open 24/7.' }),
    report({ id: 3, source: 'MATT', reason: 'HARASSMENT', note: null, prompt: null, content: 'Matt: Hey!\nMe: Hi\nMatt: You look weak.' }),
  ];
}

describe('AiReportsComponent', () => {
  let fixture: ComponentFixture<AiReportsComponent>;
  let service: jasmine.SpyObj<AiReportService>;
  let summary: WritableSignal<AiReportSummary | null>;
  let snackBar: jasmine.SpyObj<MatSnackBar>;
  let dialog: jasmine.SpyObj<MatDialog>;
  let confirmNext: boolean;

  beforeEach(async () => {
    confirmNext = true;
    dialog = jasmine.createSpyObj<MatDialog>('MatDialog', ['open']);
    dialog.open.and.callFake(
      () => ({ afterClosed: () => of(confirmNext) }) as unknown as MatDialogRef<ConfirmDialogComponent>,
    );
    summary = signal<AiReportSummary | null>(null);
    service = jasmine.createSpyObj<AiReportService>('AiReportService', ['list', 'loadSummary', 'resolve'], { summary });
    service.list.and.callFake(() => of(reports()));
    service.loadSummary.and.callFake(() => {
      summary.set({ open: 3 });
      return of({ open: 3 });
    });
    snackBar = jasmine.createSpyObj<MatSnackBar>('MatSnackBar', ['open']);

    await TestBed.configureTestingModule({
      imports: [AiReportsComponent],
      providers: [provideNoopAnimations(), provideRouter([]), { provide: AiReportService, useValue: service }],
    })
      .overrideProvider(MatSnackBar, { useValue: snackBar })
      .overrideProvider(MatDialog, { useValue: dialog })
      .compileComponents();
  });

  function render(): void {
    fixture = TestBed.createComponent(AiReportsComponent);
    fixture.detectChanges();
  }

  const el = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const card = (id: number): HTMLElement => el().querySelector(`[data-testid="ai-report-${id}"]`) as HTMLElement;
  const cards = (): string[] =>
    Array.from(el().querySelectorAll('mat-card[data-testid^="ai-report-"]')).map((c) => c.getAttribute('data-testid')!);
  const text = (root: ParentNode, selector: string): string =>
    root.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const click = (root: ParentNode, selector: string) => (root.querySelector(selector) as HTMLButtonElement).click();

  it('lists open reports in the server\'s order with source, reporter and text', () => {
    render();

    expect(service.list).toHaveBeenCalledOnceWith('OPEN');
    expect(text(el(), '[data-testid="stat-open"]')).toBe('3');
    expect(cards()).toEqual(['ai-report-1', 'ai-report-2', 'ai-report-3']);

    expect(text(card(1), '[data-testid="source-tag"]')).toBe('AI tab');
    expect(text(card(1), '[data-testid="who"]')).toBe('Inappropriate content by bob');
    expect(text(card(1), '[data-testid="note"]')).toBe('"Unsafe advice"');
    expect(text(card(1), '[data-testid="prompt"]')).toBe('How heavy should I deadlift?');
    expect(text(card(1), '[data-testid="content"]')).toBe('Lift whatever, form doesn\'t matter.');

    expect(text(card(2), '[data-testid="who"]')).toBe('Something else by Guest (AI preview)');

    expect(text(card(3), '[data-testid="source-tag"]')).toBe('Matt');
    expect(card(3).querySelector('[data-testid="prompt"]')).toBeNull();
    expect(card(3).textContent).toContain('Matt’s last lines');
    expect(card(3).querySelector('[data-testid="content"] p')?.textContent).toBe('Matt: Hey!\nMe: Hi\nMatt: You look weak.');
  });

  it('filters by source', () => {
    render();
    fixture.componentInstance.source.set('MATT');
    fixture.detectChanges();
    expect(cards()).toEqual(['ai-report-3']);

    service.list.and.returnValue(of([report()]));
    fixture.componentInstance.loadAll();
    fixture.detectChanges();
    expect(text(el(), '[data-testid="empty"]')).toContain('No reports from this source');
  });

  it('says so when there is nothing to review', () => {
    service.list.and.returnValue(of([]));
    render();
    expect(text(el(), '[data-testid="empty"]')).toContain('No reported AI answers');
  });

  it('marks a report handled after confirming, and it leaves the open list', () => {
    service.resolve.and.returnValue(of(report({ status: 'ACTIONED', resolvedBy: 'admin', resolvedAt: '2026-12-20T09:00:00Z' })));
    render();
    const summaryLoads = service.loadSummary.calls.count();

    click(card(1), '[data-testid="action"]');

    const data = dialog.open.calls.mostRecent().args[1]?.data as ConfirmDialogData;
    expect(data.title).toBe('Mark this report handled?');
    expect(service.resolve).toHaveBeenCalledOnceWith(1, 'ACTIONED');
    fixture.detectChanges();
    expect(cards()).toEqual(['ai-report-2', 'ai-report-3']);
    expect(snackBar.open).toHaveBeenCalledWith('Report marked handled', 'OK', jasmine.any(Object));
    // The count refreshes after the change
    expect(service.loadSummary.calls.count()).toBe(summaryLoads + 1);
  });

  it('closes a report as needing no action', () => {
    service.resolve.and.returnValue(of(report({ id: 3, source: 'MATT', status: 'DISMISSED' })));
    render();

    click(card(3), '[data-testid="dismiss"]');

    expect((dialog.open.calls.mostRecent().args[1]?.data as ConfirmDialogData).title).toBe('Close without action?');
    expect(service.resolve).toHaveBeenCalledOnceWith(3, 'DISMISSED');
    fixture.detectChanges();
    expect(card(3)).toBeNull();
  });

  it('does nothing when the confirmation is cancelled', () => {
    confirmNext = false;
    render();

    click(card(1), '[data-testid="action"]');
    fixture.detectChanges();

    expect(service.resolve).not.toHaveBeenCalled();
    expect(card(1)).not.toBeNull();
    expect((card(1).querySelector('[data-testid="action"]') as HTMLButtonElement).disabled).toBeFalse();
  });

  it('shows resolved reports with who closed them when "Show resolved" is on', () => {
    service.list.and.callFake((status) => of(status === 'ALL'
      ? [...reports(), report({ id: 9, status: 'ACTIONED', resolvedBy: 'staffer', resolvedAt: '2026-12-20T09:00:00Z' })]
      : reports()));
    render();

    const toggle = el().querySelector('[data-testid="show-resolved"] button') as HTMLButtonElement;
    toggle.click();
    fixture.detectChanges();

    expect(service.list).toHaveBeenCalledWith('ALL');
    expect(text(card(9), '[data-testid="status"]')).toBe('Handled');
    expect(text(card(9), '[data-testid="resolved"]')).toContain('Handled · by staffer on Dec 20, 2026');
    expect(card(9).querySelector('[data-testid="action"]')).toBeNull();
  });

  it('keeps a resolved report in place while showing resolved', () => {
    service.list.and.callFake(() => of(reports()));
    service.resolve.and.returnValue(of(report({ status: 'DISMISSED', resolvedBy: 'admin' })));
    render();
    fixture.componentInstance.showResolved = true;

    click(card(1), '[data-testid="dismiss"]');
    fixture.detectChanges();

    expect(text(card(1), '[data-testid="status"]')).toBe('No action needed');
  });

  it('reloads when another admin got there first', () => {
    service.resolve.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    render();

    click(card(1), '[data-testid="action"]');

    expect(snackBar.open).toHaveBeenCalledWith('Another admin already handled this report', 'Dismiss', jasmine.any(Object));
    expect(service.list).toHaveBeenCalledTimes(2);
  });

  it('keeps the report open when saving fails', () => {
    service.resolve.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    render();

    click(card(1), '[data-testid="action"]');
    fixture.detectChanges();

    expect(snackBar.open).toHaveBeenCalledWith('Failed to update the report', 'Dismiss', jasmine.any(Object));
    expect(card(1)).not.toBeNull();
    expect((card(1).querySelector('[data-testid="action"]') as HTMLButtonElement).disabled).toBeFalse();
  });

  it('shows a load failure and keeps the last results on a failed refresh', () => {
    render();
    service.list.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    fixture.componentInstance.loadAll();
    fixture.detectChanges();

    expect(text(el(), '[role="alert"]')).toContain('Couldn’t refresh reports');
    expect(cards().length).toBe(3);
  });

  it('refreshes every 30 seconds without a toast', fakeAsync(() => {
    render();
    service.list.calls.reset();
    tick(CHAT_REPORT_POLL_MS);
    expect(service.list).toHaveBeenCalledOnceWith('OPEN');
    discardPeriodicTasks();
  }));

  it('shows the tabs, with this one current', () => {
    render();
    const ai = el().querySelector('[data-testid="tab-ai"]') as HTMLAnchorElement;
    expect(el().querySelector('[data-testid="tab-chat"]')?.getAttribute('href')).toBe('/chat-reports');
    expect(ai.getAttribute('href')).toBe('/chat-reports/ai');
    expect(text(ai, '[data-testid="ai-open"]')).toBe('3');
  });
});
