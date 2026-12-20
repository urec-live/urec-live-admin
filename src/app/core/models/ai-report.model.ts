import { ChatReportReason, ChatReportStatus } from './chat-report.model';

/** Which AI feature wrote the reported text: the app's AI tab or Matt, the voice coach. */
export type AiReportSource = 'ASSISTANT' | 'MATT';

/** What the AI answers queue lists: open reports (oldest first), resolved ones, or both. */
export type AiReportFilter = 'OPEN' | 'RESOLVED' | 'ALL';

export const AI_REPORT_SOURCE_LABELS: Record<AiReportSource, string> = {
  ASSISTANT: 'AI tab',
  MATT: 'Matt',
};

/** How staff closed a report. AI text isn't stored on the server, so there's nothing to remove. */
export const AI_REPORT_OUTCOME_LABELS: Record<Exclude<ChatReportStatus, 'OPEN'>, string> = {
  ACTIONED: 'Handled',
  DISMISSED: 'No action needed',
};

/**
 * A member's or guest's report of an AI answer. The report carries the text itself, since AI tab
 * conversations live on the device: the question and answer, or Matt's last few lines.
 */
export interface AiReport {
  id: number;
  source: AiReportSource;
  /** Null for a guest trying the AI preview. */
  reporterUsername: string | null;
  guest: boolean;
  reason: ChatReportReason;
  note: string | null;
  /** The question asked, for an AI tab answer. */
  prompt: string | null;
  /** The answer, or Matt's lines as "Matt: …" / "Me: …". */
  content: string;
  status: ChatReportStatus;
  reportedAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
}

export interface AiReportSummary {
  open: number;
}
