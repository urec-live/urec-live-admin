import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, interval } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AiReportService } from '../../core/services/ai-report.service';
import { CHAT_REPORT_POLL_MS } from '../../core/services/chat-report-store.service';
import { CHAT_REPORT_REASON_LABELS } from '../../core/models/chat-report.model';
import {
  AI_REPORT_OUTCOME_LABELS,
  AI_REPORT_SOURCE_LABELS,
  AiReport,
  AiReportSource,
} from '../../core/models/ai-report.model';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { ReportTabsComponent } from './report-tabs.component';

/** Reported AI tab answers and Matt conversations, laid out like Chat Reports. */
@Component({
  selector: 'app-ai-reports',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSlideToggleModule,
    MatSnackBarModule,
    MatTooltipModule,
    ReportTabsComponent,
  ],
  template: `
    <div class="p-6 max-w-screen-xl mx-auto">
      <app-report-tabs />

      <!-- Header -->
      <div class="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <h1 class="text-2xl font-semibold text-gray-800">AI Answers</h1>
          <p class="text-sm text-gray-500 mt-0.5">Answers from the AI tab and Matt that members or guests reported, oldest first.</p>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <label class="flex items-center gap-2 text-sm text-gray-700">
            Source
            <select class="rounded-md border border-gray-300 bg-white px-2 py-1.5" data-testid="source"
                    [ngModel]="source()" (ngModelChange)="source.set($event)">
              <option value="ALL">All sources</option>
              <option value="ASSISTANT">AI tab</option>
              <option value="MATT">Matt</option>
            </select>
          </label>
          <div class="flex items-center gap-2 text-sm text-gray-500">
            <mat-slide-toggle [(ngModel)]="showResolved" (ngModelChange)="loadAll()" color="primary"
                              data-testid="show-resolved" aria-label="Show resolved reports">
            </mat-slide-toggle>
            <span>Show resolved</span>
          </div>
          <button mat-icon-button matTooltip="Refresh now" aria-label="Refresh reports" (click)="loadAll()" [disabled]="loading()">
            <mat-icon>refresh</mat-icon>
          </button>
        </div>
      </div>

      <!-- Stats -->
      <div class="grid grid-cols-2 gap-4 mb-6">
        <mat-card class="!py-4 !px-5">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-lg bg-red-100 flex items-center justify-center">
              <mat-icon class="text-red-600">flag</mat-icon>
            </div>
            <div>
              <p class="text-2xl font-bold text-gray-800" data-testid="stat-open">{{ summary()?.open ?? '—' }}</p>
              <p class="text-xs text-gray-500">Open reports</p>
            </div>
          </div>
        </mat-card>
      </div>

      @if (loadError()) {
        <div class="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="alert">
          {{ reports().length ? 'Couldn’t refresh reports. Showing the last loaded results.' : 'Couldn’t load reported AI answers.' }}
          <button mat-stroked-button (click)="loadAll()" [disabled]="loading()">Retry</button>
        </div>
      }

      @if (loading() && reports().length === 0) {
        <div class="flex justify-center py-16"><mat-spinner diameter="40" /></div>
      } @else if (visibleReports().length === 0 && !loadError()) {
        <mat-card class="!py-4 !px-5 text-center" data-testid="empty">
          <div class="py-10">
            <mat-icon class="!w-12 !h-12 !text-5xl text-green-500">verified_user</mat-icon>
            <p class="text-gray-700 font-medium mt-2">{{ source() === 'ALL' ? 'No reported AI answers' : 'No reports from this source' }}</p>
            <p class="text-sm text-gray-500">When someone reports an AI tab answer or Matt, it shows up here.</p>
          </div>
        </mat-card>
      } @else {
        <div class="flex flex-col gap-4">
          @for (report of visibleReports(); track report.id) {
            <mat-card class="!py-4 !px-5" [attr.data-testid]="'ai-report-' + report.id">
              <!-- Who and where -->
              <div class="flex flex-wrap items-center gap-2 mb-3">
                <span class="px-2 py-0.5 rounded-full text-xs font-semibold" data-testid="source-tag"
                      [class]="report.source === 'MATT' ? 'bg-purple-100 text-purple-700' : 'bg-brand-100 text-brand-700'">
                  {{ sourceLabels[report.source] }}
                </span>
                <span class="text-sm text-gray-700" data-testid="who">
                  <strong>{{ reasonLabels[report.reason] }}</strong>
                  by {{ report.guest ? 'Guest (AI preview)' : report.reporterUsername }}
                </span>
                <span class="text-xs text-gray-400">{{ report.reportedAt | date:'MMM d, y, h:mm a' }}</span>
                <span class="px-2 py-0.5 rounded-full text-xs font-semibold" data-testid="status"
                      [class]="report.status === 'OPEN' ? 'bg-red-500 text-white' : 'bg-gray-100 text-gray-500'">
                  {{ report.status === 'OPEN' ? 'Open' : outcomeLabels[report.status] }}
                </span>
              </div>

              @if (report.status !== 'OPEN') {
                <p class="mb-3 text-xs text-gray-500" data-testid="resolved">
                  {{ outcomeLabels[report.status] }}
                  @if (report.resolvedBy) { · by {{ report.resolvedBy }} }
                  @if (report.resolvedAt) { on {{ report.resolvedAt | date:'MMM d, y, h:mm a' }} }
                </p>
              }

              @if (report.note) {
                <p class="mb-3 text-sm text-gray-600" data-testid="note">"{{ report.note }}"</p>
              }

              <!-- What was asked and said -->
              @if (report.prompt) {
                <p class="text-xs font-semibold text-gray-500 mb-1">Question</p>
                <div class="rounded-lg bg-gray-50 border border-gray-200 p-3 mb-3" data-testid="prompt">
                  <p class="text-gray-800 whitespace-pre-line break-words">{{ report.prompt }}</p>
                </div>
              }
              <p class="text-xs font-semibold text-gray-500 mb-1">{{ report.source === 'MATT' ? 'Matt’s last lines' : 'Answer' }}</p>
              <div class="rounded-lg bg-gray-50 border border-gray-200 p-3 mb-3" data-testid="content">
                <p class="text-gray-800 whitespace-pre-line break-words">{{ report.content }}</p>
              </div>

              <!-- Actions -->
              @if (report.status === 'OPEN') {
                <div class="flex justify-end gap-2">
                  <button mat-stroked-button (click)="resolve(report, 'DISMISSED')" [disabled]="isSaving(report)" data-testid="dismiss">
                    <mat-icon>done</mat-icon> No action needed
                  </button>
                  <button mat-flat-button color="primary" (click)="resolve(report, 'ACTIONED')" [disabled]="isSaving(report)" data-testid="action">
                    <mat-icon>task_alt</mat-icon> Mark handled
                  </button>
                </div>
              }
            </mat-card>
          }
        </div>
      }
    </div>
  `,
})
export class AiReportsComponent implements OnInit {
  private service = inject(AiReportService);
  private snackBar = inject(MatSnackBar);
  private dialog = inject(MatDialog);
  private destroyRef = inject(DestroyRef);

  readonly sourceLabels = AI_REPORT_SOURCE_LABELS;
  readonly reasonLabels = CHAT_REPORT_REASON_LABELS;
  readonly outcomeLabels = AI_REPORT_OUTCOME_LABELS;
  readonly summary = this.service.summary;
  readonly reports = signal<AiReport[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal(false);
  readonly source = signal<AiReportSource | 'ALL'>('ALL');
  /** Open reports first, oldest first (the server's order); then resolved ones, latest first. */
  readonly visibleReports = computed(() =>
    this.reports().filter((report) => this.source() === 'ALL' || report.source === this.source()));
  private loadRequest?: Subscription;
  private readonly saving = signal<ReadonlySet<number>>(new Set());

  /** Also lists reports staff have closed. */
  showResolved = false;

  ngOnInit(): void {
    this.loadAll();
    interval(CHAT_REPORT_POLL_MS).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (!this.loading() && this.saving().size === 0) this.loadAll(false);
    });
  }

  isSaving(report: AiReport): boolean {
    return this.saving().has(report.id);
  }

  loadAll(showNotification = true): void {
    this.loadRequest?.unsubscribe();
    this.loading.set(true);
    this.loadError.set(false);
    this.loadRequest = this.service.list(this.showResolved ? 'ALL' : 'OPEN')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (reports) => {
          this.reports.set(reports);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.loadError.set(true);
          if (showNotification) this.snackBar.open('Failed to load reported AI answers', 'Dismiss', { duration: 3000 });
        },
      });
    this.refreshSummary();
  }

  /** Closes the report after confirming. Nothing is deleted: the text stays as the record. */
  resolve(report: AiReport, outcome: 'ACTIONED' | 'DISMISSED'): void {
    if (this.isSaving(report)) return;
    this.setSaving(report.id, true);
    const data: ConfirmDialogData = outcome === 'ACTIONED'
      ? { title: 'Mark this report handled?', message: 'Use this once you’ve acted on it, for example by reporting the answer to the team that runs the AI.', confirmLabel: 'Mark handled' }
      : { title: 'Close without action?', message: 'The report will be closed as needing no action.', confirmLabel: 'Close report' };
    this.dialog.open(ConfirmDialogComponent, { data }).afterClosed().pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (confirmed === true) this.send(report, outcome);
        else this.setSaving(report.id, false);
      });
  }

  private send(report: AiReport, outcome: 'ACTIONED' | 'DISMISSED'): void {
    this.service.resolve(report.id, outcome).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (updated) => {
        this.setSaving(report.id, false);
        this.reports.update((reports) =>
          this.showResolved
            ? reports.map((r) => (r.id === updated.id ? updated : r))
            // Resolved reports leave the default list
            : reports.filter((r) => r.id !== updated.id));
        this.refreshSummary();
        this.snackBar.open(outcome === 'ACTIONED' ? 'Report marked handled' : 'Report closed', 'OK', { duration: 3000 });
      },
      error: (err: unknown) => {
        this.setSaving(report.id, false);
        if (err instanceof HttpErrorResponse && (err.status === 404 || err.status === 409)) {
          this.snackBar.open('Another admin already handled this report', 'Dismiss', { duration: 4000 });
          this.loadAll();
        } else {
          this.snackBar.open('Failed to update the report', 'Dismiss', { duration: 3000 });
        }
      },
    });
  }

  private refreshSummary(): void {
    this.service.loadSummary().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
  }

  private setSaving(id: number, on: boolean): void {
    this.saving.update((set) => {
      const next = new Set(set);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }
}
