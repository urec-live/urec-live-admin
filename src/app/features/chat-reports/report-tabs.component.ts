import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AiReportService } from '../../core/services/ai-report.service';

/**
 * "Chat messages | AI answers" over both report queues. The AI answers page sits under Chat Reports
 * instead of having its own sidebar entry, which would push the initial bundle past its budget.
 */
@Component({
  selector: 'app-report-tabs',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="flex gap-1 mb-6 border-b border-gray-200" aria-label="Report queues">
      <a routerLink="/chat-reports" routerLinkActive="report-tab-active" [routerLinkActiveOptions]="{ exact: true }"
         ariaCurrentWhenActive="page" class="report-tab" data-testid="tab-chat">Chat messages</a>
      <a routerLink="/chat-reports/ai" routerLinkActive="report-tab-active" ariaCurrentWhenActive="page"
         class="report-tab" data-testid="tab-ai">
        AI answers
        @if ((summary()?.open ?? 0) > 0) {
          <span class="ml-1 px-1.5 rounded-full bg-red-700 text-white text-xs font-semibold" data-testid="ai-open"
                [attr.aria-label]="summary()!.open + ' open'">{{ summary()!.open }}</span>
        }
      </a>
    </nav>
  `,
  styles: [`
    .report-tab { padding: 0.5rem 0.75rem; margin-bottom: -1px; border-bottom: 2px solid transparent; color: #4b5563; font-size: 0.875rem; font-weight: 500; }
    .report-tab:hover { color: #1f2937; }
    .report-tab-active { border-bottom-color: currentColor; color: #1f2937; font-weight: 600; }
  `],
})
export class ReportTabsComponent implements OnInit {
  private service = inject(AiReportService);
  private destroyRef = inject(DestroyRef);

  readonly summary = this.service.summary;

  ngOnInit(): void {
    // The count is a hint; a failed load just leaves it off
    this.service.loadSummary().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => {} });
  }
}
