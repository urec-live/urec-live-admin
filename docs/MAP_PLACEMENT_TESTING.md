# Machine placement on the building map, and Moved / Missing reports

Admins place machines on the real building's floors in the admin Floor Map and click **Save changes**; the app's building (Mapbox) map then shows them there. Members can report a machine as **Moved** or **Missing** from the report-issue screen.

## Before deploying (Neon and prod)

The backend must run `migrations/20261201_issue_severity_map_reports.sql`. Without it, Moved/Missing reports fail with a 500 (Hibernate's old check constraint only allows the first two severities). To check whether it's needed:

```sql
SELECT conname FROM pg_constraint WHERE conrelid = 'equipment_issue_reports'::regclass AND contype = 'c';
```

On first start after deploy, `VenueFloorsInitializer` creates the five building floors (log line `Created 5 UREC building floors`). A database seeded before Level 2 existed gets just Level 2 on the next start (`Created 1 UREC building floors`). It doesn't move or create machines.

## The real gym's layout on Neon (since 2026-12-11)

Neon now holds the UREC gym's machine layout: 228 numbered copies on Levels 1, 2, 4 and 5 (Level 3 has no machines), drafted from walkthrough videos, plus 26 machine types added for it (ids 96 to 121, such as Curved Treadmill, Adjustable Bench and Smith Machine) with their exercise links. Positions are approximate: drag them into place on the Floor Map.

To see it:

1. Check out `feature/admin-map-placement` in the backend, admin and app. `main` has no map code; it only lists the new machines.
2. Run the backend against Neon (the database values in your `.env`). A local copy of Neon made before 2026-12-11 doesn't have the layout, so refresh it first.
3. Admin: run it locally (it uses `localhost:8080`) and open **Floor Map**.
4. App (emulator or phone build): it talks to the backend on your computer's port 8080 unless `EXPO_PUBLIC_BACKEND_ORIGIN` is set. Leave that unset, since the deployed backend runs `main`. The building map needs `EXPO_PUBLIC_MAPBOX_TOKEN` in `.env.local`.

Good to know:

- **Save changes** on the Floor Map writes to Neon for everyone, and replaces all of that floor's copies.
- "Restored your unsaved changes on …" in the admin means an old draft from your browser is laid over the shared layout. **Discard** drops it.
- Moved/Missing reports from the app need the migration above on Neon; nobody has checked whether Neon has it yet.
- The deployed app shows the layout only after this branch is merged and deployed.

## Automated

```bash
npx ng test --watch=false --browsers=ChromeHeadless
```

`floor-map-editor.component.spec.ts`: rooms are labelled (not the outline), a dropped copy stays unsaved until **Save changes**, which sends its rounded spot; the search narrows the catalog and jumps to placed copies, on this floor or another. The **Machine type** dropdown turns a copy into the next free copy of another machine in place (one undo step, sent on Save), and **Edit type** saves the machine through `EquipmentService.update` and renames its copies on every floor without reloading the floor. `equipment-form.component.spec.ts`: adding sends name, code and status; editing greys out the code and sends name and status. `floor-map-in-shell.spec.ts`: inside the real dashboard layout with 160 machines in the catalog, the map ends at the window's bottom and Fit puts the floor in view. `equipment-issues.component.spec.ts`: Missing/Moved rank below damage and show their names.

## Manual (local map demo)

1. Delete `~/.urec-live/map-demo.mv.db`, then `./runall.sh --map-demo` from the workspace root, and start the admin.
2. Admin: sign in as `mapadmin` / `MapDemo2026!`, open **Floor Map**. Expect Levels 1 to 5 with named rooms and 160 machines under **Equipment catalog**.
3. On Level 1 the whole floor shows (fitted), with no page scroll bar even though the catalog lists 160 machines; click **Fit** any time and the whole floor is back in the middle. Zoom with the mouse wheel or a trackpad pinch: the map zooms toward the cursor and the page doesn't scroll. Drag the grey/white background to move around. Zoom all the way in over the grey corner, then all the way out, and drag hard in every direction: the floor never leaves the screen, and zooming out stops when the whole floor fits. **−**, **+** and **Fit** in the toolbar work too, and the % between them changes. Zoom in on **Fitness**, drag a machine there (its copy #1), then click **Save changes**. Expect "Changes saved"; reload the page and it's still there.
   Open **Level 5**: only the building shows (about 1092×900 of its 2680×900 canvas), with no empty space to its west. Drop a machine on it, save, and the app shows it at that spot like on the other levels.
4. Type part of a machine's name or code in **Search equipment** (above the catalog). The catalog narrows to matches, and **On the map** lists matching copies already on a floor, with their floor. Click the copy you saved in step 3 (or press Enter for the first match): the map zooms in with it in the middle, pulsing with its name showing. Search for one on another level: the page switches to that level first. Clearing the search stops the pulse.
5. App (emulator, with `EXPO_PUBLIC_MAPBOX_TOKEN`): sign in as `mapmember`, open the Equipment tab (or leave and reopen it). Expect that copy on Level 1 where you dropped it.
6. App: open that machine, **Report a problem** → **Moved — not where the map shows**, write where it is, send. Admin **Equipment Issues** shows it with a **Moved** chip.

## Copies and drafts (how the Floor Map places machines)

Every database machine is a type in the Floor Map's **Equipment catalog**, and admins place as many numbered copies of it as they like ("Leg Curl Machine 1 #1", "#2", …), like a dress-up game. The copies are rows in `equipment_placements` (type, number, floor, spot, marker size); the machine rows never change. A copy's number is unique for its machine across all floors. Copies aren't real machines: they show "No live status" in a neutral blue-grey, and opening one opens the machine it copies. Everyone's app shows the copies; a machine with no copies isn't on the map.

While an admin edits a floor, their changes are a **draft** kept in their browser (localStorage, one per floor), so a reload, a closed tab or switching floors keeps them. **Save changes** writes the floor's whole list of copies to the database and deletes the draft; **Discard** deletes the draft and shows the database's copies again. Room edits aren't drafted.

`ddl-auto=update` creates `equipment_placements` on first start (Neon included), and adds its `floor_size` column (null means the default size); backends without this change ignore them.

Automated: `floor-plan.service.spec.ts` checks a save sends the floor's copies as machine + number, with no layout header. The editor spec covers the rest:
- "Copies": numbered copies from a catalog that doesn't shrink, saved as machine + number. Stamp mode lasts until Esc and doesn't fire after a pan. Ctrl+D, Delete, × and dragging back to the catalog all work. Removals are saved on Save, as the floor's whole list. Keys are ignored while typing.
- "undo": the button, Ctrl+Z and ⌘Z step back through adds, moves and removals. A drag is one step, and a drag onto the catalog comes back in one undo, selected. Undoing everything leaves nothing unsaved, and a save starts a fresh history.
- "drafts": the first change writes the floor's draft, and Save sends it and deletes it. A new editor (a reload) resumes it, ready to save. Switching floors keeps each floor's draft without asking, and a new copy's number skips numbers in other floors' drafts. **Discard** asks, then deletes the draft and shows the database's copies. Undoing to the saved state deletes the draft. A failed save shows the backend's reason and keeps the draft.
- "size": Ctrl-drag and ⌘-drag resize a copy without moving it, its edge following the pointer, as one undo step, from 20 to 160. The × grows slower than the copy (11 px at 20, 16 at 40, 32 at 160) and stays centred on the circle's top-right edge. A plain drag still moves it. Ctrl-click doesn't open the context menu, and a plain right-click still does. The −/+ buttons show the selected copy's size from 50% to 400%, are disabled at the limits, can be undone, and move a copy in from the floor's edge. A saved `floorSize` loads, Ctrl+D keeps it, Save sends it, and an older draft without sizes loads at the default.
- "Add type": **Add type** opens the Equipment page's form, creates the machine and reloads only the catalog, so the floor's unsaved copies stay. Cancelling adds nothing, and a failed create says so.

Manual (`./runall.sh --map-demo`, admin signed in as `mapadmin` / `MapDemo2026!`):

1. Admin **Floor Map**: every machine is under **Equipment catalog**, and the floors have no copies yet.
2. Drag a machine from the catalog onto Level 3, twice. Expect two blue-grey markers, named "<machine> #1" and "#2" on hover, the machine still in the catalog, and "Unsaved changes" with **Discard** next to **Save changes**.
3. Click the machine in the catalog. It's highlighted, and the sidebar says "Click the floor to add … · Esc to stop". Click the floor twice: #3 and #4. Drag the map to pan: no copy is added. Press Esc: clicks no longer add copies.
4. Click a copy: it gets a purple outline. Press Ctrl+D (⌘D on a Mac): a copy appears next to it, with the next free number. Press Delete: the selected copy goes. Drag another copy onto the catalog: it goes too. Hover a copy and click its ×: gone.
5. Press Ctrl+Z (⌘Z on a Mac) twice, then click **Undo** once. The last three changes from step 4 come back in reverse order. A drag counts as one step, however far it went.
6. Reload the page. Expect "Restored your unsaved changes on Level 3", the copies where you left them and **Save changes** enabled (Undo starts fresh).
7. Switch to Level 4 without saving: no prompt. Add a copy of the same machine: it takes the next number not used on Level 3's draft. Switch back to Level 3: its draft is still there.
8. On Level 3, click **Save changes**. Expect "Changes saved", and "Unsaved changes" goes away. Reload: no "Restored" message, and the copies are there (from the database now).
9. On Level 4, click **Discard**, then **Discard changes** in the dialog. The copy goes; reload: nothing restored.
10. Remove a saved copy with Delete and save: it's gone after a reload. Remove copy #2 of a machine and add a new copy of it: it takes #2 again. Remove every copy on a floor and save: the floor is empty.
11. Undo back to the saved state: "Unsaved changes" goes away, and a reload restores nothing.
12. App (`mapmember`), Equipment tab: one blue-grey marker per saved copy where you placed it, the copies by name ("#n") in the list, and no machine you didn't copy. Tap a copy, then **View equipment**: the page of the machine it copies. A workout's machine list shows the map button for a machine with copies, and the map opens on the floor of its first copy.
13. Restart the backend: the saved copies are still there.
14. Click **Add type** next to **Equipment catalog**, fill in a name and a new code, and click Save. Expect "<name> added to the catalog", the machine in the catalog, and any unsaved copies still on the floor. Drag it onto the floor: "<name> #1". A code that's already taken fails with "Failed to add equipment".
15. Click a copy. Under **Search equipment**: its name, − 100% +. Click + twice: 150%, and the marker grows around its spot. Hold Ctrl (⌘ on a Mac) and drag from near a copy's edge outward: it grows with the pointer; drag towards its centre: it shrinks, down to 50% (− is then greyed out). No right-click menu opens, also with Ctrl on a Mac. Press Ctrl+Z: the size goes back. Press Ctrl+D: the duplicate is the same size. Grow a copy next to the floor's edge: it moves in rather than past it. Save and reload: the sizes are kept, and the app's map still draws every copy at one size. Hover a 50% copy: its × is smaller than before and covers only its top-right edge, so clicking the copy's middle selects it rather than removing it. Hover a 400% copy: its × is twice the usual size, still at its top-right edge.
16. Click a saved copy. Under its size: a **Machine type** dropdown showing its machine, and **Edit type**. Pick another machine: the copy keeps its spot and size and becomes "<other machine> #n", with the next number that machine has free, and "Unsaved changes" shows. Press Ctrl+Z: it's the first machine again. Pick the other machine again and click **Save changes**, then reload: the copy is the other machine, and the first machine's copy is gone. In the app, the copy now opens the other machine's page.
17. Click a copy, then **Edit type**. The Equipment form opens with the machine's name, code and status; the code is greyed out ("Can't be changed: QR stickers use it"). Change the name and click **Save Changes**: "<name> saved", every copy of that machine on this floor is renamed at once (hover them), the catalog shows the new name, and unsaved copies stay. Switch floors: copies there have the new name too. **Cancel** changes nothing. The Equipment page's Edit dialog greys out the code the same way.
