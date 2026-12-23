import {
  Component,
  EventEmitter,
  Input,
  Output,
  inject,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { FloorPlan } from '../../core/models/floor-plan.model';
import { AuthService } from '../../core/services/auth.service';
import { AREA_COLORS } from './floor-layout-editor.component';
import {
  backup,
  upgradeSurvey,
  Context,
  Images,
  Inventory,
  keyOf,
  MachineType,
  Movement,
  norm,
  openStore,
  Pin,
  readPackage,
  reconcile,
  store,
  wire,
} from './photo-inventory';

type Viewport = [number, number, number, number];

interface Summary {
  created: number;
  matched: number;
  added: number;
  moved: number;
  removed: number;
  metadataChanges: string[];
}

@Component({
  selector: 'app-photo-review',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './photo-review.component.html',
  styleUrl: './photo-review.component.css',
})
export class PhotoReviewComponent implements OnInit, OnDestroy {
  @Input({ required: true }) floor!: FloorPlan;
  @Output() closeReview = new EventEmitter<void>();
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private db!: IDBDatabase;
  private key = '';
  private images: Images = {};
  private start?: Inventory;
  private drag?: { id: number; x: number; y: number; px: number; py: number; scale: number; pin?: Pin };
  ctx!: Context;
  d?: Inventory;
  history: Inventory[] = [];
  colors = AREA_COLORS;
  busy = true;
  message = '';
  saved = '';
  selected = '';
  photo = 0;
  url = '';
  query = '';
  category = '';
  brand = '';
  muscle = '';
  state = '';
  viewport?: Viewport;
  fullFloor = false;
  grid = true;
  snap = false;
  gridSize = 20;
  selectedIds = new Set<string>();
  showOtherPins = false;
  summary?: Summary;
  points(ps?: { x: number; y: number }[]) {
    return ps?.map((p) => p.x + ',' + p.y).join(' ');
  }
  center(ps: { x: number; y: number }[] | undefined, axis: 'x' | 'y') {
    return ps?.length ? ps.reduce((sum, p) => sum + p[axis], 0) / ps.length : 0;
  }
  get api() {
    return environment.apiUrl + '/admin/floor-plans/' + this.floor.id;
  }
  get pin() {
    return this.d?.pins.find((p) => p.id === this.selected);
  }
  type(p: Pin) {
    return this.d!.types.find((t) => t.key === p.typeKey)!;
  }
  get stale() {
    return this.d && this.d.revision !== this.ctx.revision;
  }
  get confirmed() {
    return this.d?.pins.filter((p) => p.confirmed).length || 0;
  }
  get ready() {
    return (
      !!this.d?.pins.length &&
      !this.stale &&
      this.d.pins.every((p) => p.confirmed && !this.problem(p))
    );
  }
  options(field: 'category' | 'manufacturer' | 'muscle') {
    return [
      ...new Set(
        this.d!.types.flatMap((t) =>
          field === 'muscle'
            ? t.exercises.map((m) => m.muscleGroup)
            : [t[field]],
        ).filter(Boolean),
      ),
    ].sort();
  }
  get view(): string {
    return this.mapBounds.join(' ');
  }
  private get mapBounds(): Viewport {
    if (this.viewport) return this.viewport;
    const f = this.floor;
    const points = this.d?.pins || [];
    if (this.fullFloor || !points.length) return [0, 0, f.width, f.height];
    const xs = points.map((p) => p.floorX),
      ys = points.map((p) => p.floorY);
    const x = Math.min(...xs) - 65,
      y = Math.min(...ys) - 65;
    return [
      x,
      y,
      Math.max(360, Math.max(...xs) - x + 65),
      Math.max(320, Math.max(...ys) - y + 65),
    ];
  }
  fit(fullFloor: boolean) {
    this.viewport = undefined;
    this.fullFloor = fullFloor;
  }
  zoomMap(factor: number, event?: WheelEvent) {
    if (this.drag) return;
    const [x, y, width, height] = this.mapBounds;
    const matrix = (event?.currentTarget as SVGSVGElement | undefined)?.getScreenCTM();
    const anchor = event && matrix
      ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
      : { x: x + width / 2, y: y + height / 2 };
    const nextWidth = Math.max(40, Math.min(this.floor.width * 4, width * factor));
    const ratio = nextWidth / width;
    this.viewport = [
      anchor.x + (x - anchor.x) * ratio,
      anchor.y + (y - anchor.y) * ratio,
      nextWidth,
      height * ratio,
    ];
  }
  wheel(event: WheelEvent) {
    event.preventDefault();
    this.zoomMap(Math.exp(Math.max(-100, Math.min(100, event.deltaY)) * 0.004), event);
  }
  get resizedPins() {
    return this.d?.pins.filter((pin) => this.selectedIds.has(pin.id)) ?? [];
  }
  resizeSelected(size: number) {
    if (!Number.isFinite(size)) return;
    const diameter = Math.max(20, Math.min(160, Math.round(size)));
    const changed = this.resizedPins.filter((pin) => pin.floorSize !== diameter);
    if (!changed.length) return;
    this.remember();
    for (const pin of changed) {
      pin.floorSize = diameter;
      pin.confirmed = false;
    }
    this.save();
  }
  problem(p: Pin) {
    const t = this.type(p);
    if (
      !norm(t.name) ||
      (!t.equipmentId && (!norm(t.category) || !t.exercises.length))
    )
      return 'Add a name, category and exercise.';
    if (t.exercises.some((m) => !norm(m.name) || !norm(m.muscleGroup)))
      return 'Complete the exercise and muscle group.';
    if (
      this.ctx.catalog.some(
        (c) => norm(c.name) === norm(t.name) && c.equipmentId !== t.equipmentId,
      )
    )
      return 'Select the matching catalog entry.';
    if (
      !Number.isInteger(p.copy) ||
      p.copy < 1 ||
      p.copy > 999 ||
      this.ctx.occupied.includes('db-' + t.equipmentId + '#' + p.copy)
    )
      return 'Choose an unused copy number (1–999).';
    if (
      ![p.floorX, p.floorY, p.floorSize].every(Number.isFinite) ||
      p.floorX < 0 ||
      p.floorY < 0 ||
      p.floorX > this.floor.width ||
      p.floorY > this.floor.height ||
      p.floorSize < 20 ||
      p.floorSize > 160
    )
      return 'Check the pin coordinates and size.';
    for (const q of this.d!.pins) {
      if (q === p) continue;
      if (q.floorX === p.floorX && q.floorY === p.floorY)
        return 'Move coincident pins apart.';
      if (norm(p.assetTag) && norm(p.assetTag) === norm(q.assetTag))
        return 'Asset tag already used.';
      if (q.typeKey === p.typeKey && q.copy === p.copy)
        return 'Duplicate copy. Change the number or remove the duplicate.';
      if (
        q.typeKey !== p.typeKey &&
        (norm(this.type(q).name) === norm(t.name) ||
          (t.equipmentId && this.type(q).equipmentId === t.equipmentId))
      )
        return 'Consolidate duplicate catalog matches.';
    }
    return '';
  }
  status(p: Pin) {
    return this.problem(p)
      ? 'Conflict'
      : p.confirmed
        ? 'Confirmed'
        : p.identity === 'Uncertain'
          ? 'Uncertain'
          : 'Pending';
  }
  mapPinVisible(p: Pin) {
    if (!this.selected || this.showOtherPins) return this.visible(p);
    return p.confirmed || this.selectedIds.has(p.id);
  }
  visible(p: Pin) {
    const t = this.type(p);
    return (
      (!this.state ||
        (this.state === 'Unconfirmed'
          ? !p.confirmed
          : this.status(p) === this.state)) &&
      (!this.category || t.category === this.category) &&
      (!this.brand || t.manufacturer === this.brand) &&
      (!this.muscle ||
        t.exercises.some((m) => m.muscleGroup === this.muscle)) &&
      norm(
        [
          t.name,
          t.model,
          p.assetTag,
          p.id,
          ...t.exercises.map((m) => m.name),
        ].join(' '),
      ).includes(norm(this.query))
    );
  }
  reset() {
    this.state = this.category = this.brand = this.muscle = this.query = '';
  }
  fail(e: any) {
    this.message =
      e?.error?.message || e?.message || 'Unable to complete this action.';
    this.busy = false;
  }
  async context() {
    this.ctx = await firstValueFrom(
      this.http.get<Context>(this.api + '/import-context'),
    );
  }
  async ngOnInit() {
    try {
      await this.context();
      this.key = JSON.stringify([
        environment.apiUrl,
        this.ctx.gymId,
        this.auth.getUsername(),
        this.floor.id,
      ]);
      this.db = await openStore();
      [this.d, this.images] = await store(this.db, this.key);
      if (this.d) {
        if (upgradeSurvey(this.d)) await store(this.db, this.key, this.d);
        this.select(this.d.pins.find((p) => !p.confirmed) || this.d.pins[0]);
        this.saved = 'Restored from this browser';
      }
      this.busy = false;
    } catch (e) {
      this.fail(e);
    }
  }
  ngOnDestroy() {
    URL.revokeObjectURL(this.url);
    this.db?.close();
  }
  async load(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (
      !file ||
      (this.d &&
        !confirm(
          'Replace this local review? Export a backup first to keep it.',
        ))
    )
      return;
    this.busy = true;
    this.message = '';
    try {
      const { d, images } = await readPackage(file, this.floor);
      upgradeSurvey(d);
      await this.context();
      if (!d.revision) reconcile(d, this.ctx);
      await store(this.db, this.key, d, images);
      this.images = images;
      this.d = d;
      this.history = [];
      this.reset();
      this.summary = undefined;
      this.select(d.pins.find((p) => !p.confirmed) || d.pins[0]);
      this.saved = 'Saved in this browser';
      this.busy = false;
    } catch (e) {
      this.fail(e);
    }
  }
  async download() {
    this.busy = true;
    try {
      await backup(this.d!, this.images);
    } catch (e) {
      this.fail(e);
    } finally {
      this.busy = false;
    }
  }
  async discard() {
    if (
      !confirm(
        'Delete this browser’s review and reference photos? The published floor will stay unchanged.',
      )
    )
      return;
    try {
      await store(this.db, this.key, null);
      this.d = undefined;
      this.images = {};
      this.history = [];
      this.select();
      this.summary = undefined;
    } catch (e) {
      this.fail(e);
    }
  }
  sync() {
    if (
      !confirm(
        'Restore current published locations for matching copies, retain new pins and reset confirmations?',
      )
    )
      return;
    this.remember();
    reconcile(this.d!, this.ctx);
    this.save();
  }
  pickWithKey(pin: Pin, event: Event) {
    if (!(event instanceof KeyboardEvent) || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    this.pick(pin, event);
  }
  pick(p: Pin, event: MouseEvent | KeyboardEvent) {
    if (event.shiftKey || event.ctrlKey || event.metaKey) {
      const ids = new Set(this.selectedIds);
      if (ids.has(p.id)) ids.delete(p.id);
      else ids.add(p.id);
      this.select(ids.has(p.id) ? p : this.d?.pins.find((pin) => ids.has(pin.id)));
      this.selectedIds = ids;
      return;
    }
    this.select(p);
  }
  select(p?: Pin, index = 0) {
    if (!p || p.id !== this.selected) {
      this.selectedIds = new Set(p ? [p.id] : []);
      this.showOtherPins = false;
    }
    this.selected = p?.id || '';
    this.photo = index;
    URL.revokeObjectURL(this.url);
    const blob = p && this.images[p.photos[index]];
    this.url = blob ? URL.createObjectURL(blob) : '';
  }
  remember(snapshot = structuredClone(this.d!)) {
    this.history.push(snapshot);
    if (this.history.length > 30) this.history.shift();
  }
  undo() {
    if (!this.history.length) return;
    this.d = this.history.pop()!;
    this.select(this.pin || this.d.pins[0]);
    this.save();
  }
  save() {
    this.summary = undefined;
    this.saved = 'Saving…';
    store(this.db, this.key, this.d!)
      .then(() => (this.saved = 'Saved in this browser'))
      .catch(() => (this.saved = 'Save failed. Export a backup now.'));
  }
  change(fn: () => void, shared = false) {
    this.remember();
    const p = this.pin!;
    fn();
    for (const q of this.d!.pins)
      if (q === p || (shared && q.typeKey === p.typeKey)) q.confirmed = false;
    this.save();
  }
  edit(obj: any, field: string, value: any, shared = false) {
    if (obj[field] === value) return;
    if (shared && 'muscleGroup' in obj) {
      this.remember();
      for (const t of this.d!.types) {
        for (const m of t.exercises)
          if (norm(m.name) === norm(obj.name)) {
            Object.assign(m, { [field]: value });
            for (const p of this.d!.pins)
              if (p.typeKey === t.key) p.confirmed = false;
          }
      }
      this.save();
    } else this.change(() => (obj[field] = value), shared);
  }
  match(id: number | null) {
    const p = this.pin!,
      t = this.type(p);
    const c = this.ctx.catalog.find((x) => x.equipmentId === id);
    if (!c) {
      this.edit(t, 'equipmentId', undefined, true);
      return;
    }
    const other = this.d!.types.find(
      (x) => x.equipmentId === id && x.key !== t.key,
    );
    if (
      !confirm(
        'Use ' +
          c.name +
          ' for this group? Existing exercise links will be retained.',
      )
    )
      return;
    this.change(() => {
      const dest = other || t;
      if (!other) {
        const links = t.exercises.filter(
          (m) => !c.exercises.some((x) => norm(x.name) === norm(m.name)),
        );
        Object.assign(t, {
          ...structuredClone(c),
          key: t.key,
          category: c.category || t.category,
          manufacturer: c.manufacturer || t.manufacturer,
          model: c.model || t.model,
        });
        t.exercises.push(...links);
      } else
        for (const q of this.d!.pins)
          if (q.typeKey === t.key) q.typeKey = dest.key;
    }, true);
  }
  addMovement(t: MachineType, name: string) {
    const known = [
      ...this.ctx.movements,
      ...this.d!.types.flatMap((t) => t.exercises),
    ].find((m) => norm(m.name) === norm(name));
    const m = known
      ? structuredClone(known)
      : {
          name: name.trim(),
          muscleGroup: '',
          secondaryMuscles: '',
          equipmentType: 'MACHINE',
          trainingType: 'STRENGTH',
          loggingMode: 'WEIGHT_REPS',
          movementPattern: '',
          instructions: '',
        };
    if (m.name && !t.exercises.some((x) => norm(x.name) === norm(m.name)))
      this.change(() => t.exercises.push(m), true);
  }
  known(m: Movement) {
    return this.ctx.movements.some((x) => norm(x.name) === norm(m.name));
  }
  unlink(t: MachineType, i: number) {
    this.change(() => t.exercises.splice(i, 1), true);
  }
  duplicate(p: Pin) {
    this.remember();
    const q = {
      ...structuredClone(p),
      id: crypto.randomUUID(),
      copy: 1,
      confirmed: false,
      assetTag: '',
      position: 'Estimated',
    };
    while (
      this.d!.pins.some((x) => keyOf(x) === keyOf(q)) ||
      this.ctx.occupied.includes(
        'db-' + this.type(p).equipmentId + '#' + q.copy,
      )
    )
      q.copy++;
    q.floorX += p.floorX + 50 > this.floor.width ? -50 : 50;
    this.d!.pins.push(q);
    this.select(q);
    this.save();
  }
  remove(p: Pin) {
    if (
      !confirm(
        'Remove ' + this.type(p).name + ' #' + p.copy + ' from the draft?',
      )
    )
      return;
    this.remember();
    this.d!.pins = this.d!.pins.filter((q) => q !== p);
    this.select(this.d!.pins.find((q) => !q.confirmed) || this.d!.pins[0]);
    this.save();
  }
  confirmPin(p: Pin) {
    if (this.problem(p)) return;
    this.remember();
    p.confirmed = true;
    const pins = this.d!.pins,
      i = pins.indexOf(p);
    const next = [...pins.slice(i + 1), ...pins.slice(0, i)].find(
      (q) => !q.confirmed && this.visible(q),
    );
    if (next) this.select(next);
    else {
      this.reset();
      this.select(pins.find((q) => !q.confirmed) || p);
    }
    this.save();
  }
  down(event: PointerEvent, pin?: Pin) {
    if (this.drag || event.button !== 0) return;
    if (pin) {
      event.stopPropagation();
      this.pick(pin, event);
      if (event.shiftKey || event.ctrlKey || event.metaKey) return;
      this.start = structuredClone(this.d!);
    }
    const target = event.currentTarget as SVGGraphicsElement;
    const scale = target.getScreenCTM()?.a;
    if (!scale) return;
    event.preventDefault();
    this.viewport = this.mapBounds;
    target.setPointerCapture(event.pointerId);
    this.drag = {
      id: event.pointerId, x: event.clientX, y: event.clientY, scale, pin,
      px: pin?.floorX ?? this.viewport[0], py: pin?.floorY ?? this.viewport[1],
    };
  }
  move(event: PointerEvent) {
    const drag = this.drag;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = (event.clientX - drag.x) / drag.scale;
    const dy = (event.clientY - drag.y) / drag.scale;
    if (!dx && !dy) return;
    if (drag.pin) {
      const step = this.snap ? this.gridSize : 1;
      drag.pin.floorX = Math.max(0, Math.min(this.floor.width, Math.round((drag.px + dx) / step) * step));
      drag.pin.floorY = Math.max(0, Math.min(this.floor.height, Math.round((drag.py + dy) / step) * step));
    } else {
      const [, , width, height] = this.mapBounds;
      this.viewport = [drag.px - dx, drag.py - dy, width, height];
    }
  }
  up(event: PointerEvent) {
    const drag = this.drag;
    if (!drag || drag.id !== event.pointerId) return;
    if (drag.pin && (drag.pin.floorX !== drag.px || drag.pin.floorY !== drag.py)) {
      this.remember(this.start);
      drag.pin.confirmed = false;
      this.save();
    }
    this.drag = undefined;
    this.start = undefined;
  }
  async submit(publish = false) {
    if (!this.ready || this.busy || !this.d || (publish && !this.summary))
      return;
    this.busy = true;
    this.message = '';
    try {
      const present = new Set(
        this.d.pins.map((p) => 'db-' + this.type(p).equipmentId + '#' + p.copy),
      );
      const removed = this.ctx.existing
        .filter((p) => !present.has(keyOf(p)))
        .map(keyOf);
      if (
        !publish &&
        removed.length &&
        !confirm('Remove published copies ' + removed.join(', ') + '?')
      )
        return;
      this.d.removed = removed;
      const result = await firstValueFrom(
        this.http.post<Summary>(
          this.api + (publish ? '/publish-import' : '/validate-import'),
          wire(this.d),
        ),
      );
      if (!publish) this.summary = result;
      else {
        await store(this.db, this.key, null);
        this.closeReview.emit();
      }
    } catch (e: any) {
      this.fail(e);
      this.summary = undefined;
      if (e.status === 409) await this.context();
    } finally {
      this.busy = false;
    }
  }
}
