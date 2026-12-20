# AI answers queue: testing guide (admin)

Google Play's AI-generated content policy: members (and guests trying the AI preview) can report an AI
tab answer or what Matt said, and staff review the reports. Branch `feature/report-ai-content` in the
backend, app and admin. The backend endpoints are `GET /api/admin/ai-reports?status=OPEN|RESOLVED|ALL`,
`GET /api/admin/ai-reports/summary` and `POST /api/admin/ai-reports/{id}/resolve` (ADMIN only).

## What's here

- **Chat Reports → AI answers** (`/chat-reports/ai`, `features/chat-reports/ai-reports.component.ts`).
  `ReportTabsComponent` puts "Chat messages | AI answers" over both queues, with the open AI count on the
  second tab. It has no sidebar entry or badge of its own: the initial bundle is ~0.1 kB under its 500 kB
  budget, and a root store or nav item would tip it over. Both pages are lazy-loaded.
- Same layout as Chat Reports (merged from `fix/ios-app-store-blockers`): open reports oldest first (the
  server's order), a **Show resolved** toggle (`status=ALL`, resolved ones after the open ones, latest first),
  a source filter (All / AI tab / Matt), a refresh button, an open count, and a 30 s refresh.
- Each card: source (AI tab or Matt), reason, reporter (or "Guest (AI preview)"), time, note, the question
  (AI tab answers), and the answer or Matt's last lines.
- **Mark handled** (ACTIONED) and **No action needed** (DISMISSED) each ask first. Nothing is deleted:
  the AI text isn't stored anywhere else, so the report stays as the record. A 404/409 means another admin
  got there first: it says so and reloads.
- `AiReportService` (`core/services/ai-report.service.ts`), models in `core/models/ai-report.model.ts`.

## Automated tests

```bash
npx ng test --watch=false --browsers=ChromeHeadless --include src/app/features/chat-reports/ai-reports.component.spec.ts --include src/app/core/services/ai-report.service.spec.ts --include src/app/features/chat-reports/chat-reports.component.spec.ts
```

- `ai-reports.component.spec.ts` (13): the list shows source, reporter (guest too), note, question and
  answer, and Matt's lines; source filter; empty state; Mark handled and No action needed confirm, call the
  API with the outcome, drop the report from the open list and refresh the count; cancelling does nothing;
  Show resolved lists closed reports with who closed them; a 409 reloads; a failed save keeps the report;
  a failed refresh keeps the last results; the 30 s refresh; the tabs.
- `ai-report.service.spec.ts` (3): URLs, the summary signal, the resolve body.
- `shell-sidebar-layout.spec.ts` "Equipment Issues in full" fails on main too (2adbcc8, after the theme
  refresh): not from this branch.

## Manual test

1. Run the backend from the same branch (`APP_GUESTAI_ENABLED=true` for guest reports) and `npm start`.
2. In the app, report an AI tab answer as a member, one as a guest, and Matt once (see the app's guide).
3. Sign in to the admin site as an ADMIN, open **Chat Reports**, then the **AI answers** tab. The tab shows
   3, and the three reports are listed oldest first with source, reporter ("Guest (AI preview)" for the
   guest) and text.
4. Choose **Matt** in Source: only Matt's report shows.
5. **Mark handled** on one, confirm: it leaves the list and the count drops to 2. Turn on **Show resolved**:
   it's back, marked "Handled · by <you> on <date>", without buttons.
6. **Chat messages** tab: the chat report queue is unchanged (oldest open first, Show resolved, and Remove
   message asks first).
