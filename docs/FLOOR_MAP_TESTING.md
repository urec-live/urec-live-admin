# Floor map editor

Use the isolated four-floor backend demo and accounts documented in the neighboring `app/EQUIPMENT_MAP_TESTING.md`. Start this app with `npm start -- --host 127.0.0.1 --port 4200`, then open http://localhost:4200/floor-map as `mapadmin`.

Rooms & places edits the floor's version-1 layout. Create a rectangle/polygon, name it, set its type, click it and drag/resize it or edit vertex coordinates, then Save layout. Equipment positions uses the same layout beneath machine markers and saves through the existing positions endpoint. Save each mode separately. Confirming navigation discards unsaved changes; Cancel retains them. Browser reload/close prompts for unsaved drafts.

## Zoom and pan in Rooms & places

The tab zooms and pans like Equipment positions (both use `floor-zoom.ts`).

1. Open **Floor Map**, then **Rooms & places**. The building is fitted and centred, with no scroll bars. Click through Levels 1 to 5: each opens fitted, Level 5 included, although its building fills only the east of its floor.
2. Zoom with the mouse wheel or a trackpad pinch over a room. The spot under the cursor stays put, and the toolbar's percentage follows. It stops at 400%, and zooming out stops once the whole floor fits. **−**, **+** and **Fit** in the toolbar do the same.
3. Without clicking a room first, drag anywhere, rooms included. The map moves, no room does, and the sidebar still says "Layout saved".
4. Click a room (blue outline), then drag it. It follows the pointer at any zoom. Drag one of its corners: only that corner moves. The handles stay the same size on screen at any zoom.
5. Hold Shift and drag over the selected room: the map moves and the room doesn't.
6. Zoom in anywhere and click **+ Rectangle**. The new area appears in the middle of what you see. Delete it, or switch floors and choose **Discard changes**.
7. Change a room, then **Save layout**: the zoom and position stay. Switch to **Equipment positions**: it's fitted, with a zoom of its own, and shows the change.
8. Reload the page (F5). **Equipment positions** opens with the whole floor fitted, not at 100%: clicking **Fit** changes nothing.
9. On **Equipment positions**, drag a machine onto the floor and don't save. On **Rooms & places**, move a room and don't save. Click **Save changes** at the top. The machine saves, while the room stays where you moved it and the sidebar still says "Unsaved layout changes". Clicking another floor asks before discarding it. **Save layout**, reload the page, and both are there.

Automated: `floor-layout-editor.component.spec.ts` ("zoom and pan"), `floor-map-editor.component.spec.ts` ("zoom on Rooms & places", "while the backend answers") and `floor-map-in-shell.spec.ts`.

The backend must support `PUT /api/admin/floor-plans/{id}/layout`; deploy its additive JSONB migration first. The editor remains scoped to UREC. Ground is floorNumber 0.

Validation: `npm run build` passed; four focused ChromeHeadless tests passed with `npm test -- --watch=false --browsers=ChromeHeadless --include=src/app/features/floor-map/floor-layout-editor.component.spec.ts`. Browser inspection verified persisted room-label changes and unsaved floor-switch protection. Native member-app gesture checks are separate.
