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

The admin Floor Map's **Local layout** switch (non-production admin builds) works like a dress-up game. Every database machine becomes a type in the **Equipment catalog**, and admins place as many numbered copies of it as they like ("Leg Curl Machine 1 #1", "#2", …). The copies are saved only in the backend repo's `venue/equipment-locations.json`, and the database never changes. Saves with the switch off go to the database as before. The file is keyed by machine code, copy number and level (the floor's `floorNumber`), so it works on any database, and it's committed like any other file. Copies aren't real machines: they show "No live status" in a neutral blue-grey, and opening one opens the machine it copies. In the app, only someone who turns on **Settings → Developer → Local map layout** (dev builds) sees them; everyone else keeps the database layout. Both switches send the header `X-Map-Layout: local`.

The file only places machines whose codes exist in the database the backend is using: Neon's real machines and the map demo's 160 have different codes, so a layout made on one doesn't place the other's machines. Running this backend against Neon creates the building floors there on first start, and any level it doesn't have yet on a later one (`VenueFloorsInitializer`).

Automated: `floor-plan.service.spec.ts` covers the header: it goes on every machine-position request while the switch is on, and the switch survives a reload. The editor spec covers the rest:
- "Local layout switch": turning it on reloads from the local layout, and unsaved moves are kept unless the admin agrees to discard them.
- "Local layout copies": numbered copies from a catalog that doesn't shrink, saved as machine + number. Stamp mode lasts until Esc and doesn't fire after a pan. Ctrl+D, Delete, × and dragging back to the catalog all work. Removals are saved on Save, as the floor's whole list, and there's no DELETE call. Keys are ignored while typing.
- "undo": the button, Ctrl+Z and ⌘Z step back through adds, moves and removals. A drag is one step, and a drag onto the catalog comes back in one undo, selected. Undoing everything leaves nothing unsaved, and a save starts a fresh history.
- In database mode, × still calls DELETE and refills the unassigned list.

Manual:

1. Start the backend from `urec-live-backend` (`./runall.sh` for Neon, or `./runall.sh --map-demo`) and the admin. The file path is relative to the backend's working folder; a backend without that folder (prod) answers local saves with 409.
2. Admin **Floor Map**: turn on **Local layout**. Expect the amber banner, and every machine under **Equipment catalog**. The file starts empty, so the floors have no copies.
3. Drag a machine from the catalog onto Level 1, twice. Expect two blue-grey markers, named "<machine> #1" and "#2" on hover, and the machine still in the catalog.
4. Click the machine in the catalog. It's highlighted, and the sidebar says "Click the floor to add … · Esc to stop". Click the floor three times: three more copies (#3 to #5). Drag the map to pan: no copy is added. Press Esc: clicks no longer add copies.
5. Click a copy: it gets a purple outline. Press Ctrl+D (⌘D on a Mac): a copy appears next to it, with the next free number. Press Delete: the selected copy goes. Drag another copy onto the catalog: it goes too. Hover a copy and click its ×: gone.
6. Press Ctrl+Z (⌘Z on a Mac) twice, then click **Undo** in the toolbar once. The last three changes from step 5 come back in reverse order: the × removal, the drag back to the catalog (the copy returns where it was, selected), then the Delete. A drag counts as one step, however far it went. Keep undoing to the start: "Unsaved changes" goes away and **Undo** greys out. Add a few copies again for the next step. Ctrl+Z in the search box undoes typing, not the map.
7. Click **Save changes**. Expect "Changes saved", and `git diff` in the backend shows the copies in `venue/equipment-locations.json` (`code`, `copy`, `level`, `x`, `y`). Reload the page: they're all still there, and **Undo** is greyed out (saving starts a fresh history). Turn the switch off: the database layout, unchanged.
8. Turn the switch back on. Remove a saved copy with Delete. Expect "Unsaved changes". Click another floor: it asks to discard. Click **Discard changes**, then go back: the copy is there again. Remove every copy on a floor and save: the file lists none on that level.
9. Remove copy #2 of a machine and add a new copy of the same machine. It takes the number #2 again.
10. App: Profile → Settings → Developer → **Local map layout** on, then open the Equipment tab. Expect one blue-grey marker per copy where you placed it, the copies by name ("#n") in the list, and no machine you didn't copy. Tap a copy, then **View equipment**: the page of the machine it copies. Turn the switch off and reopen the tab: the database layout again.
11. Move a copy without saving, then flip the switch: it asks to discard first, and **Cancel** leaves the switch as it was.

