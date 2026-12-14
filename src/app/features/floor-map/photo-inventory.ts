import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

export interface Movement {
  name: string;
  muscleGroup: string;
  secondaryMuscles: string;
  equipmentType: string;
  trainingType: string;
  loggingMode: string;
  movementPattern: string;
  instructions: string;
}
export interface MachineType {
  key: string;
  equipmentId?: number;
  name: string;
  manufacturer: string;
  model: string;
  category: string;
  exercises: Movement[];
}
export interface Pin {
  id: string;
  typeKey: string;
  copy: number;
  floorX: number;
  floorY: number;
  floorSize: number;
  assetTag: string;
  confirmed: boolean;
  identity: string;
  position: string;
  photos: string[];
  notes: string;
}
export interface Inventory {
  version: number;
  floorNumber: number;
  width: number;
  height: number;
  revision: string;
  pins: Pin[];
  types: MachineType[];
  photos: Record<string, string>;
  removed: string[];
}
export interface Context {
  gymId: number;
  revision: string;
  catalog: MachineType[];
  existing: Pin[];
  movements: Movement[];
  occupied: string[];
}
export type Images = Record<string, Blob>;
export const norm = (s: string) => s?.trim().toLowerCase() || '';
export const keyOf = (p: Pin) => p.typeKey + '#' + p.copy;
export function wire(d: Inventory) {
  return {
    revision: d.revision,
    removed: d.removed,
    types: d.types
      .filter((t) => d.pins.some((p) => p.typeKey === t.key))
      .map(
        ({
          key,
          equipmentId,
          name,
          manufacturer,
          model,
          category,
          exercises,
        }) => ({
          key,
          equipmentId,
          name,
          manufacturer,
          model,
          category,
          exercises: exercises.map(
            ({
              name,
              muscleGroup,
              secondaryMuscles,
              equipmentType,
              trainingType,
              loggingMode,
              movementPattern,
              instructions,
            }) => ({
              name,
              muscleGroup,
              secondaryMuscles,
              equipmentType,
              trainingType,
              loggingMode,
              movementPattern,
              instructions,
            }),
          ),
        }),
      ),
    pins: d.pins.map(
      ({ typeKey, copy, floorX, floorY, floorSize, assetTag, confirmed }) => ({
        typeKey,
        copy,
        floorX,
        floorY,
        floorSize,
        assetTag,
        confirmed,
      }),
    ),
  };
}

// Preserve every existing copy until the reviewer explicitly removes or reconciles it.
export function reconcile(d: Inventory, ctx: Context) {
  const original = !!d.revision;
  d.revision = ctx.revision;
  d.removed = [];
  for (const t of d.types) {
    const match = ctx.catalog.find((c) =>
      t.equipmentId
        ? c.equipmentId === t.equipmentId
        : norm(t.name) === norm(c.name),
    );
    t.equipmentId = match?.equipmentId;
    if (match && !original) {
      t.manufacturer ||= match.manufacturer;
      t.model ||= match.model;
      t.category ||= match.category;
      for (const m of match.exercises)
        if (!t.exercises.some((x) => norm(x.name) === norm(m.name)))
          t.exercises.push(m);
    }
    t.exercises = t.exercises.map(
      (m) => ctx.movements.find((x) => norm(x.name) === norm(m.name)) ?? m,
    );
  }
  for (const p of d.pins) p.confirmed = false;
  for (const p of ctx.existing) {
    const old = ctx.catalog.find((t) => t.key === p.typeKey)!;
    let t = d.types.find((x) => x.equipmentId === old.equipmentId);
    if (!t) {
      t = structuredClone(old);
      d.types.push(t);
    }
    const same = d.pins.find((x) => x.typeKey === t.key && x.copy === p.copy);
    if (same) {
      same.floorX = p.floorX;
      same.floorY = p.floorY;
      same.floorSize = p.floorSize;
      same.assetTag = p.assetTag || same.assetTag;
      same.notes =
        'Existing copy at the published location. Check this match. ' +
        same.notes;
    } else
      d.pins.push({
        ...p,
        typeKey: t.key,
        id: crypto.randomUUID(),
        confirmed: false,
        identity: 'Existing',
        position: 'Published',
        photos: [],
        notes: 'Existing placement. Check against the survey.',
      });
  }
}

export async function readPackage(
  file: File,
  floor: { floorNumber: number; width: number; height: number },
) {
  if (file.size > 512 * 1024 * 1024) throw Error('Package exceeds 512 MB.');
  let size = 0;
  const parts = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (e) => {
      if (!/^(inventory\.json|[\w.-]+\.jpe?g)$/i.test(e.name)) return false;
      size += e.originalSize;
      if (size > 512 * 1024 * 1024 || e.originalSize > 32 * 1024 * 1024)
        throw Error('Package exceeds extraction limits.');
      return true;
    },
  });
  const d: Inventory = JSON.parse(strFromU8(parts['inventory.json']));
  if (
    d.version !== 1 ||
    d.floorNumber !== floor.floorNumber ||
    d.width !== floor.width ||
    d.height !== floor.height
  )
    throw Error('Choose the matching floor and dimensions.');
  const types = new Set(d.types.map((t) => t.key));
  if (
    !Array.isArray(d.pins) ||
    !d.pins.length ||
    d.pins.length > 1000 ||
    types.size !== d.types.length ||
    new Set(d.pins.map((p) => p.id)).size !== d.pins.length ||
    !d.types.every(
      (t) =>
        typeof t.key === 'string' &&
        !!t.key &&
        typeof t.name === 'string' &&
        [t.manufacturer, t.category, t.model].every(
          (x) => x == null || typeof x === 'string',
        ) &&
        Array.isArray(t.exercises) &&
        t.exercises.every((m) => typeof m.name === 'string'),
    ) ||
    !d.pins.every(
      (p) =>
        typeof p.id === 'string' &&
        typeof p.confirmed === 'boolean' &&
        Array.isArray(p.photos) &&
        (p.assetTag == null || typeof p.assetTag === 'string') &&
        types.has(p.typeKey) &&
        [p.floorX, p.floorY, p.floorSize, p.copy].every(Number.isFinite) &&
        p.photos.every((id) => Object.hasOwn(d.photos, id)),
    )
  )
    throw Error('Invalid types or placements.');
  const images: Images = Object.create(null);
  for (const [id, name] of Object.entries(d.photos)) {
    if (
      !/^[\w-]+$/.test(id) ||
      !parts[name] ||
      parts[name][0] !== 255 ||
      parts[name][1] !== 216
    )
      throw Error('Invalid reference photo ' + id);
    images[id] = new Blob([parts[name]], { type: 'image/jpeg' });
  }
  return { d, images };
}

export async function backup(d: Inventory, images: Images) {
  const files: Record<string, Uint8Array> = {
    'inventory.json': strToU8(JSON.stringify(d)),
  };
  for (const [id, blob] of Object.entries(images))
    files[d.photos[id]] = new Uint8Array(await blob.arrayBuffer());
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' }),
  );
  a.download = 'floor' + d.floorNumber + '-draft.zip';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// Only rewrite the photos when replacing a package. Draft edits are small transactions.
export function openStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('urec-photo-review', 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore('inventory');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export function store(
  db: IDBDatabase,
  key: string,
  d?: Inventory | null,
  images?: Images,
): Promise<[Inventory, Images]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
      'inventory',
      d === undefined ? 'readonly' : 'readwrite',
    );
    const s = tx.objectStore('inventory');
    const photos = key + '/photos';
    if (d === undefined) {
      const data = s.get(key),
        refs = s.get(photos);
      tx.oncomplete = () => resolve([data.result, refs.result]);
    } else {
      if (d === null) {
        s.delete(key);
        s.delete(photos);
      } else {
        s.put(d, key);
        if (images) s.put(images, photos);
      }
      tx.oncomplete = () => resolve([d!, images!]);
    }
    tx.onabort = () => reject(tx.error);
  });
}

// The first Dec 14 survey put the extra elliptical six pixels from its neighbour.
// Only repair the exact original estimate in local drafts and their backups.
export function upgradeSurvey(d: Inventory): boolean {
  if (d.floorNumber !== 2 || d.width !== 2480 || d.height !== 900) return false;
  const pin = d.pins.find((p) => p.id === 'F2-B06' && p.typeKey === 'F2-34');
  if (
    !pin ||
    pin.confirmed ||
    pin.floorX !== 1588 ||
    pin.floorY !== 36 ||
    pin.floorSize !== 34 ||
    pin.position !== 'Estimated' ||
    !d.pins.some((p) => p.floorX === 1582 && p.floorY === 36) ||
    d.pins.some(
      (p) =>
        Math.hypot(p.floorX - 1049, p.floorY - 54) < (p.floorSize + 34) / 2,
    )
  )
    return false;
  pin.floorX = 1049;
  pin.floorY = 54;
  return true;
}
