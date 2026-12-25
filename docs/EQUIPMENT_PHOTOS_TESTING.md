# Testing: pictures of machines (admin)

Branch `feature/equipment-map-card`, with the same name in the backend and app repositories. The backend must run that branch too.

On the **Equipment** page, staff give each machine a picture. Members see it in the bubble that opens when they tap the machine on the app's map. A machine without a picture shows a drawing there.

- The table has a **Picture** column: a thumbnail, or a camera icon where a picture is missing. Clicking it opens the machine's form.
- **Edit Equipment** and **Add Equipment** show the picture, with **Upload picture** / **Replace picture** and **Remove**. Nothing changes until you save. **Edit type** and **Add type** on the Floor Map open the same form.
- The browser turns the file into an upright JPEG of at most 1600 px before sending it, so a large phone photo is fine. A file the browser can't read (such as HEIC in Chrome) shows a message.
- One picture per machine type: all its numbered copies on the map share it.
- The page now loads every machine. Before, it stopped at 200.
- The search no longer breaks when a machine has no code.

## Automated

```bash
npx ng test --watch=false --browsers=ChromeHeadless
```

`equipment-form.component.spec.ts` (preview, shrinking, removing, an unreadable file), `equipment.service.spec.ts` (the machine is saved first, then its picture; a failed picture doesn't look like a failed save) and `equipment-list.component.spec.ts` (thumbnails, search).

`shell-sidebar-layout.spec.ts` ("Equipment Issues" next to the badge) can fail on Windows. It fails on `main` too.

## Manual

Prerequisites: the backend from this branch on port 8080, `npm start`, an admin account, and two pictures (a phone photo taken upright is a good test).

1. Open **Equipment**. Machines without a picture show a camera icon.
2. Click one, then **Upload picture** and choose the phone photo. The preview is upright. **Save Changes**: "Equipment updated", and the thumbnail appears.
3. Click the thumbnail, **Replace picture**, choose the other one, save. The thumbnail changes at once.
4. Click it, **Remove**, then **Cancel**: the picture is still there. **Remove** and save: the camera icon is back.
5. **Add Equipment** with a name, a code and a picture. The new row has its thumbnail.
6. Choose a file that isn't a picture (for example a text file renamed to `.jpg`). The form says it can't be read, and keeps the picture it had.
7. **Floor Map**: click a copy of a machine with a picture, then **Edit type**. The form shows its picture.
8. In the app (this branch), open that machine on the map: the bubble shows the picture.
