## Shared team workflow

Read `docs/TEAM_WORKFLOW.md` before making changes. It defines the shared setup, task ownership, verification, and handoff rules for Codex and Claude Code. Verify architecture notes against source and stay within the current task. Work priorities come from current task instructions.

# CLAUDE.md — UREC Live Admin Dashboard

## Project Overview

UREC Live is a gym management and fitness tracking platform. This repo is the **admin dashboard** — an Angular web application used by gym staff and rec center directors to manage equipment, exercises, users, and monitor live gym activity.

**Business purpose:** The admin dashboard is what turns UREC Live from "a fitness app" into "a gym management platform" — it's what we sell to gym owners.

**Current source scope:** Dashboard analytics, equipment/exercise/user management, activity logs, live monitoring, staff help requests, and floor-map editing are implemented. Source presence is not proof that every flow has passed hosted end-to-end validation.

---

## Business Context

- **Solo founder** (CS student) building a B2B SaaS product
- **Target users**: Rec center staff, gym managers, facility directors
- **What they care about**: Reducing equipment complaints, tracking utilization, justifying new equipment purchases
- **This dashboard must look professional** — it's the first thing a potential gym client sees in a demo

---

## Architecture

| Layer | Technology |
|-------|-----------|
| Framework | Angular 17+ with standalone components |
| Language | TypeScript (strict mode) |
| Styling | Tailwind CSS + Angular Material |
| Charts | ng2-charts (Chart.js wrapper) |
| Real-time | @stomp/rx-stomp (RxJS-native STOMP WebSocket) |
| QR Codes | angularx-qrcode |
| HTTP | Angular HttpClient with HttpInterceptor for JWT |
| Routing | Angular Router with lazy-loaded routes |
| Deployment | Vercel (`vercel.json` configured) |

### Backend Connection

- **Auth**: POST `/api/auth/login` → JWT → stored in localStorage
- **Admin endpoints**: All under `/api/admin/**` — ADMIN role required
- **WebSocket**: STOMP over SockJS at `/ws`, subscribe to `/topic/machines`
- **Environment config**: `src/environments/environment.ts` (dev) / `environment.prod.ts` (prod)
  - Local browser sessions use `http://localhost:8080`; non-local/prod builds use the configured Railway backend origin.

---

## Project Structure

```
src/
├── app/
│   ├── core/
│   │   ├── services/
│   │   │   ├── auth.service.ts          # Login, token management, hasAdminRole()
│   │   │   ├── equipment.service.ts     # CRUD on /api/admin/equipment
│   │   │   ├── exercise.service.ts      # CRUD + link/unlink on /api/admin/exercises
│   │   │   ├── analytics.service.ts     # Live snapshot, usage, peak hours, user stats
│   │   │   ├── activity.service.ts      # Activity list, filters, and summary
│   │   │   ├── user.service.ts          # /api/admin/users endpoints
│   │   │   ├── floor-plan.service.ts    # Floor CRUD and equipment positions
│   │   │   ├── help-request.service.ts  # /api/admin/help-requests endpoints
│   │   │   ├── help-request-store.service.ts # Polled help request queue + alerts (toast, chime, tab title)
│   │   │   ├── chime.service.ts         # Web Audio "cabin call" chime, mute setting
│   │   │   ├── backend-status.service.ts # Whether requests reach the backend; unreachableKind(), notice wording/timings
│   │   │   └── websocket.service.ts     # RxStomp client, /topic/machines observable
│   │   ├── guards/
│   │   │   └── auth.guard.ts
│   │   ├── interceptors/
│   │   │   ├── jwt.interceptor.ts       # Auto-attach Bearer token, handle 401 refresh
│   │   │   └── backend-status.interceptor.ts # Reports every answer/failure to BackendStatusService
│   │   └── models/
│   │       ├── auth.model.ts
│   │       ├── equipment.model.ts       # Equipment, CreateEquipmentRequest, EquipmentStatus
│   │       ├── exercise.model.ts
│   │       ├── analytics.model.ts       # LiveSnapshot, UsageStats, PeakHours, ActivityLogEntry
│   │       ├── help-request.model.ts    # HelpRequest, statuses, labels, needsStaff(), outcomeLabel()
│   │       └── user.model.ts
│   ├── features/
│   │   ├── auth/login/                  # Login page (public route)
│   │   ├── dashboard/
│   │   │   ├── dashboard-home/          # Summary cards + charts + activity feed
│   │   │   └── live-monitor/            # Real-time machine status grid
│   │   ├── help-requests/               # Staff queue for members' "Call staff" requests
│   │   ├── equipment/
│   │   │   ├── equipment-list/          # Paginated table + CRUD dialogs + QR print
│   │   │   └── equipment-form/          # Create/edit dialog component
│   │   ├── exercises/                   # Exercise management
│   │   ├── users/                       # User management + role assignment
│   │   ├── activity/                    # Activity log view
│   │   └── floor-map/                   # Floor CRUD and equipment positioning
│   ├── shared/
│   │   ├── components/
│   │   │   ├── sidebar/                 # Collapsible nav sidebar
│   │   │   ├── topbar/
│   │   │   ├── shell/                   # Main layout wrapper
│   │   │   ├── qr-dialog/               # QR code display + download
│   │   │   ├── confirm-dialog/          # Reusable confirmation dialog
│   │   │   └── backend-notice/          # "Can't reach UREC Live" card (in AppComponent, so every page)
│   │   └── pipes/
│   ├── app.routes.ts
│   └── app.config.ts
├── environments/
│   ├── environment.ts       # localhost in local browser; Railway otherwise
│   └── environment.prod.ts  # Railway backend origin
└── styles.scss
```

---

## Routes

| Path | Component | Notes |
|------|-----------|-------|
| `/login` | LoginComponent | Public |
| `/dashboard` | DashboardHomeComponent | Default after login |
| `/help-requests` | HelpRequestsComponent | Members calling staff to a machine; On the way / Too busy / Done helping |
| `/equipment` | EquipmentListComponent | Full CRUD |
| `/equipment-issues` | EquipmentIssuesComponent | Member-reported machine problems; per-report status toggles |
| `/exercises` | ExercisesComponent | CRUD + equipment linking |
| `/users` | UsersComponent | List + role management |
| `/activity` | ActivityComponent | Activity feed |
| `/live-monitor` | LiveMonitorComponent | Real-time machine grid |
| `/floor-map` | FloorMapEditorComponent | Floor CRUD + drag-and-drop equipment positions |

All routes except `/login` are wrapped in `ShellComponent` and protected by `AuthGuard`.

---

## What's Complete

### Dashboard Home (`/dashboard`)
- 4 summary stat cards: total machines, occupied, available, active users
- Bar chart: top 10 equipment by usage (week/month toggle)
- Bar chart: peak hours by time of day (week/month toggle)
- Recent activity feed (last 5 events)
- Auto-refreshes snapshot every 30 seconds

### Equipment Management (`/equipment`)
- Angular Material data table with pagination, column sorting
- Search filter (by name/code) + status filter dropdown
- Create, edit, delete equipment (dialogs)
- QR code generation and display per machine
- Bulk QR printing from multi-select

### Equipment Issues (`/equipment-issues`)
- One expansion panel per machine with member reports (not-working first); per-report status toggle (New · Acknowledged · Repairing · Resolved) plus "Set all open reports to"
- Stat cards, search/severity filters, "Show resolved", 30s auto-refresh
- `EquipmentIssueStore` (root, started/stopped by the shell for the signed-in session) polls every 10 s — open reports plus `loadSummary()`. Polling, not WebSocket (sockjs-client crashes in the browser). The first load (including resolved reports, to learn the highest id) is a silent baseline; later reports get a toast with **View** and are emitted on `arrivals$`, which the Issues page and the Dashboard's Recent Activity reload on. No chime and no tab title — those belong to help requests
- `EquipmentIssueService.summary` signal (kept current by the store) feeds the page, the sidebar badge (reports awaiting review) and the Dashboard's "N out of order" line under Total Machines
- The sidebar has a fixed width (`!w-72` = 18rem in the shell) so a badge can't widen it over the page; 18rem plus `!ml-2` on each badge (in place of MDC's 28px trailing gap) keeps "Equipment Issues" and "Help Requests" uncut next to a 3-digit count. `shell-sidebar-layout.spec.ts` measures this in Chrome
- "Set all open reports to …" always asks first, and so does resolving a single report (`ConfirmDialogComponent`, "Are you sure?"); other single-report changes save straight away
- Failed saves and cancelled confirmations reset the toggle explicitly via its `MatButtonToggleGroup` ref — the `[value]` binding alone can't undo a click when nothing changed in between
- Per-machine "Out of order" switch (`PUT /api/admin/equipment-issues/equipment/{id}/out-of-order`) blocks member check-ins; resolving a machine's last open report puts it back in service (server rule, mirrored locally for single-report changes)
- Members can withdraw their own open report as filed by mistake. It's then RESOLVED with `withdrawnAt` set: shown with a "Withdrawn by member" chip in place of the status toggle, and the server refuses status changes (409). A 409 on a single report, or a 404 on "set all" (nothing open left), shows why and reloads the list. Withdrawing never changes the machine's status
- Severities, worst first (`ISSUE_SEVERITIES`): Not working, Damaged, Missing, Moved. Missing/Moved mean the floor map shows the machine in the wrong place; fix it on the Floor Map page
- `EquipmentStatus` includes `'Out of Order'` (Equipment page dropdown/filter, live monitor and floor-map editor colour it grey)

### Help Requests (`/help-requests`)
- Stat cards (New, On the way, Too busy); open queue oldest first with "Waiting N min" (15 s clock) and who is on the way; **On the way / Too busy / Done helping** (disabled per request while saving; a 409/404 says "already closed or changed" and refreshes)
- **Recently closed** (`GET /history`) with outcome and time to first response; **Sound** switch
- `HelpRequestStore` polls `GET /api/admin/help-requests` every 5 s for the whole signed-in session (the shell calls `start()`/`stop()`). **Polling, not WebSocket:** `sockjs-client` crashes in the browser (see Testing). The first load is a silent baseline; later arrivals get a toast with **View**, the chime and "(N)" in the tab title
- The shell passes `needsStaffCount()` (new + Too busy) to the sidebar's `helpBadge` input, an amber badge on Help Requests
- `ChimeService` synthesises the chime with Web Audio (no sound file); `armUnlock()` resumes audio on the first click/keypress, since browsers block it until then; mute persists in `localStorage`
- Activity page labels `HELP_REQUESTED`, `HELP_STATUS_CHANGED`, `HELP_CLOSED`

### Chat Reports (`/chat-reports`)
- Members report community or direct messages from the app (long press → Report). The page lists reported messages grouped by message, open first: channel, sender (and recipient for DMs), what was said or the GIF/sticker image, and each report's reason, reporter and note. A photo (`kind` IMAGE) shows the image, linked to the full size in a new tab, with its caption under it ("Photo unavailable" if the backend sent no URL). Photo URLs expire (2 h by default), so a page left open that long needs a reload. It shows the original even if the sender deleted it ("Deleted by sender")
- **Keep message** dismisses the open reports; **Remove message** (asks first) shows "Removed by staff" in place of the message for members, live, and marks the reports actioned. A 404/409 means another admin got there first: it says so and reloads. "Show resolved" lists closed reports too
- `ChatReportStore` (root, started/stopped by the shell) polls `GET /api/admin/chat-reports/summary` every 30 s; the first load is a silent baseline, and later increases in open reports get a toast with **View**. `stop()` also clears `ChatReportService.summary`, since root services outlive a sign-out and the next admin would otherwise see the last one's count. The shell passes `openMessages()` to the sidebar's `chatReportsBadge` input (red badge). The label is "Chat Reports" because "Reported Messages" didn't fit next to a 2-digit badge (`shell-sidebar-layout.spec.ts` checks)
- Activity page labels `CHAT_MESSAGE_REPORTED`, `CHAT_REPORT_DISMISSED`, `CHAT_MESSAGE_REMOVED`
- The initial bundle sits just under its 500 kB warning budget, and the global Tailwind CSS counts toward it: prefer utility classes the app already uses (on 2026-11-03 nine new ones on this page were enough to tip it over)

### Auth
- Login page with admin role validation (rejects non-ADMIN accounts)
- JWT stored in localStorage, attached to all requests via interceptor
- Auto-refresh on 401, redirect to login on refresh failure. A refresh that can't reach the server (no answer, 502/503/504) keeps the admin signed in

### Backend unreachable notice
- `backendStatusInterceptor` (registered after `jwtInterceptor`, so the request, the refresh and the retry are each reported) tells `BackendStatusService` about every answer and failure. No answer (status 0, which includes CORS failures) or a 502/503/504 from Railway's proxy means unreachable; any other answer, error codes included, means reachable. Requests are numbered as they start, and a failure from one that started before a newer answer is ignored (not timed, so clock changes don't matter). Nothing extra is sent to check. The STOMP connection doesn't report.
- `BackendUnreachableNoticeComponent` (in `AppComponent`, so the login page too) is a fixed card at the top, above Material dialogs (`z-[1100]`). It hides itself after 10 s; once it's gone (on its own, closed, or turned into "Connected again" for 3 s), failures don't bring it back for 30 s. **Try again** (`GET /api/auth/test`, as text, 10 s timeout) stops the 10 s while it checks, and a failed check shows "Still can't reach" for a fresh 10 s; closing the card cancels it. Wording and timings: `backend-status.service.ts`.
- Use `unreachableKind(error)` for other messages about failed requests, with `UNREACHABLE_COPY[kind].short` for toasts, as the login page does.

### WebSocket
- RxStomp service connects on dashboard init
- Subscribes to `/topic/machines`, exposes `BehaviorSubject<MachineStatus[]>`
- Auto-reconnects on disconnect (5 attempts, exponential backoff)
- Disconnects on logout

### Exercises, Users, Activity, and Floor Maps
- Exercise CRUD and equipment linking are wired through `ExerciseService`.
- User creation, role updates, deletion, search, and filtering are wired through `UserService`.
- Activity summary, filtering, pagination, and refresh are wired through `ActivityService`.
- Floor plans support create/update/delete, an equipment catalog, drag positioning and **Save changes**. The backend seeds the real building's Levels 1 to 5 (rooms at 20 px per metre, polygons labelled at their corners' average; voids unlabelled), so spots saved here are where the app's building map shows the machines. The equipment canvas has no scroll bars: the wheel or a trackpad pinch (a ctrl+wheel event) zooms around the cursor (from Fit up to 400%), dragging the background pans, and −/+/Fit sit in the toolbar. The zoom and pan are `FloorZoom` (`floor-zoom.ts`), a base class the **Rooms & places** tab shares; the toolbar's buttons act on the open tab (`shownZoom()`). Zooming and panning can't lose the floor: a side bigger than the viewport keeps covering it, and a smaller one stays inside. The map shows only the floor's rooms and saved machines with a 40 px margin (the whole floor when it has no rooms), so Level 5, whose building fills only the east of the canvas it shares with the other levels, isn't mostly empty; spots are still saved in whole-floor pixels (`view()` in the editor). A floor opens fitted. **Search equipment** (top of the right sidebar) matches name or code: it narrows the catalog and lists matching copies already on a floor; clicking one (or Enter for the first) switches to its floor and centres it at 150% or closer, its marker pulsing with its name shown. Drops and drags divide screen pixels by the zoom. Chrome/Edge/Firefox only; Safari sends pinches as gesture events, which aren't handled. The machines are a catalog, and the floor holds numbered copies of them (the backend's `equipment_placements`):
- The **Equipment catalog** (`getUnassignedEquipment`, every machine) never shrinks. **Add type** next to its heading opens the Equipment page's `EquipmentFormComponent` and creates the machine (`EquipmentService.create`; the backend puts it in the UREC gym), then reloads only the catalog, so the floor's unsaved copies stay. Specs that build the editor need a fake `EquipmentService`, since the real one needs `HttpClient`.
- Copies are named like "Squat Rack #2", taking the smallest number that machine has free on any floor, saved or in another floor's draft (the backend refuses a taken number with 409). They're blue-grey with the status "No live status", and their ids mirror the backend's `-(machine id × 1000 + copy)`.
- To add copies, drag a card onto the floor, or click it for stamp mode: each floor click adds one, a pan doesn't count, and Esc stops.
- Clicking a copy selects it (outlined). Ctrl/⌘+D then duplicates it, and Delete/Backspace removes it. The keys listen on `window`, not `document`, because `document:` pulls Angular's `resolveDocument` into the initial bundle (+50 bytes). They're ignored in inputs and while a dialog is open.
- × or dragging a copy onto the catalog also removes it. The × grows with the square root of the copy's size (16 px at the default, 11 px at 50%, 32 px at 400%; `removeButton()`), centred on the circle's top-right edge, so it covers at most a corner of a small copy.
- Each copy has a size: its marker's width in floor pixels (`size` on the canvas, saved as `floorSize`), 20 to 160 (the backend's limits), 40 by default, shown as 50% to 400%. Ctrl-drag or ⌘-drag on a copy resizes it instead of moving it, and its edge follows the pointer. The −/+ buttons under **Search equipment** step the selected copy by 10 without dragging, which WCAG 2.2's dragging rule (2.5.7) asks for. A resize is one undo step, a duplicate keeps its size, and a copy grown past the view's edge moves in. Markers block the context menu on Ctrl-click, which is a right click on a Mac, so Ctrl-drag works there too. Angular calls `preventDefault()` when an event binding returns `false`, so that binding is a ternary, not `&&`. Drafts made before sizes load at the default. The percentage comes from a method: the `number` pipe would add about 4 kB to the initial bundle, past its budget.
- Under the selected copy's size: the **Machine type** dropdown (a native `<select>` over the catalog) turns the copy into a copy of another machine, in the same spot and size, with that machine's next free number (`changeType`, one undo step; the old copy goes on Save). **Edit type** opens `EquipmentFormComponent` for the copy's machine and saves it at once (`EquipmentService.update`), then renames that machine's copies on the canvas and in `floors()` and reloads only the catalog. Other floors' drafts keep the old name until saved. The backend never changes a machine's code (`UpdateEquipmentRequest` has none; QR stickers use it), so the form greys the code out when editing, on the Equipment page too.
- Removals wait for **Save changes** (`removedUnsaved`), which sends the floor's whole list as `{equipmentId: <machine>, copy, floorX, floorY, floorSize}`.
- **Undo** (toolbar), Ctrl+Z or ⌘Z step back through the floor's changes. Before each add, duplicate, removal or drag (one step per drag), `record()` keeps the floor, `removedUnsaved` and the selection. Changes replace the list and its items, so the stored list needs no copy. The history is cleared whenever a floor loads, including the reload after Save. There's no redo.
- Unsaved changes are a **draft** in localStorage (`floorMap.draft.<floor id>`, `{equipment, removed}`). An `effect` writes it while `hasUnsavedChanges()` and removes it once that's false (Save, Discard, undoing to the saved state). `applyFloor` writes the floor it leaves first, since the effect may not have run yet, then resumes the new floor's draft if it has one ("Restored your unsaved changes on …"). So a reload, a closed tab or another floor keeps machine changes, and only unsaved room edits (`layoutDirty`) ask before leaving or switching floors.
- **Save changes** deletes the draft before the reload, so the reload can't restore it. A failed save shows the backend's `message` (the floor-plan endpoints return their reason, e.g. "<machine> #n is already on <floor>") and keeps the draft. **Discard** asks, deletes the draft and re-applies the floor from the database.
- **Rooms & places** (`FloorLayoutEditorComponent`) draws the whole floor, so areas can go anywhere, but Fit frames its areas (`frame()`), and zooming out stops with the whole floor in view. A click selects an area and only the selected one drags; any other drag pans, and Shift pans over the selected one. That's because the building outline and Fitness cover the floor: if every area dragged, there'd be nowhere to pan from. Handles and the selected outline are divided by the zoom, so they keep their size on screen. Drags move in whole floor pixels, and a new area appears in the middle of the view. Saving keeps the zoom; another floor is fitted afresh.
- While floors reload (after a save, or a floor's edit), the spinner covers the editor instead of replacing it: only a page with no floor yet shows the spinner alone. So the first Fit has a map to measure, and **Save changes** on the machines leaves unsaved room edits alone. `FloorLayoutEditorComponent` keeps its draft when the same floor comes back while it's `dirty`, and `applyFloor` clears `layoutDirty` only for another floor. Specs for this need a backend that answers later (`Subject`s): `of(...)` answers before the first render and hides such bugs.

Testing guides: `docs/MAP_PLACEMENT_TESTING.md`, and `docs/FLOOR_MAP_TESTING.md` for Rooms & places

---

## Coding Conventions

- **Standalone components** everywhere (no NgModules for feature components)
- **Reactive forms** for all forms (`FormGroup`, `FormControl`, `Validators`)
- **Services** handle all HTTP calls — components never call `HttpClient` directly
- **RxJS best practices**: `async` pipe in templates, `takeUntilDestroyed()` for subscriptions
- **Lazy loading**: feature routes use `loadComponent` / `loadChildren`
- **No `any` types** — all API responses typed in `core/models/`
- **Naming**: `equipment-list.component.ts`, `equipment.service.ts`
- **Smaller `mat-icon`s**: set width and height along with the font size. The login logo does this with an inline style, and the Floor Map's machine icons with style bindings, since they scale with the copy's size. A font size alone leaves Material's 24 px box with the glyph at its left, so the icon sits off centre in a circle.
- **Tailwind vs Material**: Material injects its component styles after the global stylesheet, so a Tailwind class loses to a Material rule of the same specificity (e.g. `.mat-drawer { width: var(--mat-sidenav-container-width) }`, which is `auto` in indigo-pink). Use the `!` modifier, as in `!w-72` or `!py-4`. The shell's `!flex` on `mat-sidenav-content` (Material sets `display: block`) is what gives `<main>` the window's height: pages scroll inside `<main>` under a fixed top bar, and a full-height page like the Floor Map fits the window. Without it the Floor Map's map grew as tall as the unassigned list and Fit centred the floor off screen (`floor-map-in-shell.spec.ts`)

---

## Validation still required

- Run each affected flow against the agreed backend revision; a successful Angular build is not API, WebSocket, auth-role, or hosted-deployment proof.
- Validate localhost and hosted environment routing separately.

---

## How to Run

```bash
# Requires a Node/npm version validated for this repository
npm ci
npm start
# Opens at http://localhost:4200

# Build for production
ng build --configuration production
```

Spring Boot backend must be running for API calls and WebSocket.

## Testing

```bash
npx ng test --watch=false --browsers=ChromeHeadless   # Karma + Jasmine
```

- Fake services with `jasmine.createSpyObj`; pass signals as spy properties (e.g. `{ requests: signal([]) }`, `{ summary: signal(null) }`)
- `MatSnackBarModule` provides its own `MatSnackBar`, so stub it with `TestBed.overrideProvider`, not `providers`
- Polling and clocks: `fakeAsync` + `tick`, then `discardPeriodicTasks()` or `fixture.destroy()`
- `ChimeService` takes its `AudioContext` from the `AUDIO_CONTEXT_FACTORY` token, so specs pass a fake
- Keep component styles small (`anyComponentStyle` budget: 6kb warning / 10kb error) — prefer Tailwind utilities
- Karma loads the app's global styles (Material theme + Tailwind), so layout bugs can be tested by measuring rendered elements (`getBoundingClientRect`, `scrollWidth`); see `shell-sidebar-layout.spec.ts`. Roboto isn't loaded in tests, but the fallback font measures within a pixel for the sidebar labels
- Specs can't import `WebsocketService` (or `LiveMonitorComponent`): `sockjs-client` references Node's `global`, which isn't defined in the browser. The same bare `global` ships in the production Live Monitor bundle, so that page likely crashes on load until `window.global = window` is defined
- Testing guides: `EQUIPMENT_ISSUES_TESTING.md`, `HELP_REQUESTS_TESTING.md`, `BACKEND_UNREACHABLE_TESTING.md`, `CHAT_MEDIA_TESTING.md` and `CHAT_PHOTOS_TESTING.md`

---

## Design Guidelines

- **Professional and clean** — B2B product, not a consumer app
- Data tables should feel enterprise (sortable, filterable, paginated)
- Live monitor should feel "alive" — subtle animations on status changes
- Charts: simple and glanceable (gym manager has 30 seconds)
- Mobile-responsive for tablet use by staff

---

## Roadmap

Historical roadmap ideas such as advanced analytics, push notification management, multi-tenancy, billing, white-label theming, and external API keys are not implemented and are not authorization to add scope. Follow the current task.
