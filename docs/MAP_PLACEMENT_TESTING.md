# Machine placement on the building map, and Moved / Missing reports

Admins place machines on the real building's floors in the admin Floor Map and click **Save changes**; the app's building (Mapbox) map then shows them there. Members can report a machine as **Moved** or **Missing** from the report-issue screen.

## Before deploying (Neon and prod)

The backend must run `migrations/20261201_issue_severity_map_reports.sql`. Without it, Moved/Missing reports fail with a 500 (Hibernate's old check constraint only allows the first two severities). To check whether it's needed:

```sql
SELECT conname FROM pg_constraint WHERE conrelid = 'equipment_issue_reports'::regclass AND contype = 'c';
```

On first start after deploy, `VenueFloorsInitializer` creates the five building floors (log line `Created 5 UREC building floors`). A database seeded before Level 2 existed gets just Level 2 on the next start (`Created 1 UREC building floors`). It doesn't move or create machines.

## Automated

```bash
npx ng test --watch=false --browsers=ChromeHeadless
```

`floor-map-editor.component.spec.ts`: rooms are labelled (not the outline), a dropped machine stays unsaved until **Save changes**, which sends its rounded spot; the search narrows the unassigned list and jumps to placed machines, on this floor or another. `floor-map-in-shell.spec.ts`: inside the real dashboard layout with 160 unassigned machines, the map ends at the window's bottom and Fit puts the floor in view. `equipment-issues.component.spec.ts`: Missing/Moved rank below damage and show their names.

## Manual (local map demo)

1. Delete `~/.urec-live/map-demo.mv.db`, then `./runall.sh --map-demo` from the workspace root, and start the admin.
2. Admin: sign in as `mapadmin` / `MapDemo2026!`, open **Floor Map**. Expect Level 1, 3, 4 and 5 with named rooms and 160 machines under **Unassigned Equipment**.
3. On Level 1 the whole floor shows (fitted), with no page scroll bar even though 160 machines are unassigned; click **Fit** any time and the whole floor is back in the middle. Zoom with the mouse wheel or a trackpad pinch: the map zooms toward the cursor and the page doesn't scroll. Drag the grey/white background to move around. Zoom all the way in over the grey corner, then all the way out, and drag hard in every direction: the floor never leaves the screen, and zooming out stops when the whole floor fits. **−**, **+** and **Fit** in the toolbar work too, and the % between them changes. Zoom in on **Fitness**, drag a machine there, then click **Save changes**. Expect "Changes saved"; reload the page and it's still there.
   Open **Level 5**: only the building shows (about 1092×900 of its 2680×900 canvas), with no empty space to its west. Drop a machine on it, save, and the app shows it at that spot like on the other levels.
4. Type part of a machine's name or code in **Search equipment** (above the unassigned list). The unassigned list narrows to matches, and **On the map** lists matching machines already on a floor, with their floor. Click the machine you saved in step 3 (or press Enter for the first match): the map zooms in with it in the middle, pulsing with its name showing. Search for one on another level: the page switches to that level first. Clearing the search stops the pulse.
5. App (emulator, with `EXPO_PUBLIC_MAPBOX_TOKEN`): sign in as `mapmember`, open the Equipment tab (or leave and reopen it). Expect that machine on Level 1 where you dropped it.
6. App: open that machine, **Report a problem** → **Moved — not where the map shows**, write where it is, send. Admin **Equipment Issues** shows it with a **Moved** chip.

## Local layout (try placements without changing the database)

The admin Floor Map's **Local layout** switch (non-production admin builds) loads and saves machine positions in the backend repo's `venue/equipment-locations.json` instead of the database. Saves with it off go to the database as before. The file is keyed by machine code and level (the floor's `floorNumber`), so it works on any database, and it's committed like any other file. In the app, only someone who turns on **Settings → Developer → Local map layout** (dev builds) sees it; everyone else keeps the database layout. Both switches send the header `X-Map-Layout: local`.

The file only places machines whose codes exist in the database the backend is using: Neon's real machines and the map demo's 160 have different codes, so a layout made on one doesn't place the other's machines. Running this backend against Neon creates the building floors there on first start, and any level it doesn't have yet on a later one (`VenueFloorsInitializer`).

Automated: `floor-plan.service.spec.ts` (the header goes on every machine-position request while the switch is on, and the switch survives a reload) and the editor spec's "Local layout switch" cases (turning it on reloads from the local layout; unsaved moves are kept unless the admin agrees to discard them).

Manual:

1. Start the backend from `urec-live-backend` (`./runall.sh` for Neon, or `./runall.sh --map-demo`) and the admin. The file path is relative to the backend's working folder; a backend without that folder (prod) answers local saves with 409.
2. Admin **Floor Map**: turn on **Local layout**. Expect the amber banner, and every machine not in the file under **Unassigned Equipment** (the file starts empty).
3. Drag a machine onto Level 1 and click **Save changes**. Expect "Changes saved", and `git diff` in the backend shows the machine in `venue/equipment-locations.json`. Turn the switch off: the machine is back where the database has it.
4. App: Profile → Settings → Developer → **Local map layout** on, then open the Equipment tab. Expect the machine where you dropped it. Turn it off and reopen the tab: the database layout again.
5. Move a machine without saving, then flip the switch: it asks to discard first, and **Cancel** leaves the switch as it was.

Known gap: live machine updates (someone checks in) still carry the database position, so with the app switch on, that machine can jump until the tab refetches (reopen it).
