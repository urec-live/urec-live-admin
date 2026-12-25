import {
  Component,
  ElementRef,
  Input,
  Output,
  EventEmitter,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  ViewChild,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  FloorArea,
  FloorPlan,
  FloorLayout,
} from '../../core/models/floor-plan.model';
import { FloorPlanService } from '../../core/services/floor-plan.service';
import { FloorBox, FloorZoom } from './floor-zoom';

export const AREA_COLORS: Record<string, string> = {
  pool: '#D9EEF7',
  court: '#F1E4CC',
  track: '#DEE8E1',
  turf: '#D5E9C9',
  strength: '#EDF1EF',
  cardio: '#E9EFF6',
  studio: '#F1ECF7',
  room: '#F2F3F4',
  amenity: '#EEF0F2',
  stairs: '#DBE1E5',
  elevator: '#DBE1E5',
  entrance: '#E5F1E9',
  void: '#F9FAFB',
};
@Component({
  selector: 'app-floor-layout-editor',
  standalone: true,
  imports: [CommonModule, FormsModule],
  styles: [
    `
      :host {
        display: flex;
        flex: 1;
        min-height: 0;
      }
      button {
        padding: 8px 12px;
        border-radius: 6px;
        background: #eaf3ed;
        color: #216c50;
      }
      input,
      select {
        width: 100%;
        padding: 7px;
        border: 1px solid #cedcd2;
        border-radius: 5px;
      }
      label {
        font-size: 12px;
        color: #516b5b;
      }
      .fields {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }
    `,
  ],
  template: `
    <!-- Zooms and pans like Equipment positions: the wheel or a pinch zooms, dragging anything unselected pans -->
    <div
      #viewport
      class="flex-1 relative overflow-hidden bg-gray-100 cursor-grab"
      (wheel)="onWheel($event)"
      (mousedown)="startPan($event)"
    >
      <svg
        [attr.width]="floor.width"
        [attr.height]="floor.height"
        class="absolute bg-white rounded-xl"
        style="left: 0; top: 0; transform-origin: 0 0"
        [style.transform]="'translate(' + pan().x + 'px, ' + pan().y + 'px) scale(' + zoom() + ')'"
        aria-label="Floor area editor"
      >
        @for (a of draft.areas; track a.id) {
          <g
            (mousedown)="drag($event, a)"
            (click)="select(a)"
            [style.cursor]="selectedId === a.id ? 'move' : null"
          >
            @if (a.shape === 'rect') {
              <rect
                [attr.x]="a.x"
                [attr.y]="a.y"
                [attr.width]="a.width"
                [attr.height]="a.height"
                rx="8"
                [attr.fill]="colors[a.kind]"
                [attr.stroke]="selectedId === a.id ? '#193D75' : '#B8C7BE'"
                [attr.stroke-width]="selectedId === a.id ? 4 / zoom() : 2"
              />
            } @else {
              <polygon
                [attr.points]="points(a)"
                [attr.fill]="colors[a.kind]"
                [attr.stroke]="selectedId === a.id ? '#193D75' : '#B8C7BE'"
                [attr.stroke-width]="selectedId === a.id ? 4 / zoom() : 2"
              />
            }
            <text
              [attr.x]="bounds(a).x + bounds(a).width / 2"
              [attr.y]="bounds(a).y + 26"
              text-anchor="middle"
              fill="#4A5D53"
              font-size="18"
            >
              {{ a.name }}
            </text>
          </g>
        }
        @for (eq of floor.equipment; track eq.id) {
          @if (eq.floorX !== null && eq.floorY !== null) {
            <circle
              [attr.cx]="eq.floorX"
              [attr.cy]="eq.floorY"
              r="9"
              fill="#216C50"
              stroke="white"
              stroke-width="2"
              pointer-events="none"
            />
          }
        }
        <!-- Divided by the zoom, so the handles stay 16-18 px on screen at any zoom -->
        @if (selected; as a) {
          @if (a.shape === 'rect') {
            <rect
              [attr.x]="a.x! + a.width! - 8 / zoom()"
              [attr.y]="a.y! + a.height! - 8 / zoom()"
              [attr.width]="16 / zoom()"
              [attr.height]="16 / zoom()"
              fill="#193D75"
              style="cursor:se-resize"
              (mousedown)="drag($event, a, 'resize')"
            />
          } @else {
            @for (p of a.points; track $index) {
              <circle
                [attr.cx]="p.x"
                [attr.cy]="p.y"
                [attr.r]="9 / zoom()"
                fill="#193D75"
                stroke="white"
                [attr.stroke-width]="1 / zoom()"
                style="cursor:crosshair"
                (mousedown)="drag($event, a, 'vertex', $index)"
              />
            }
          }
        }
      </svg>
    </div>
    <aside class="w-72 border-l bg-white overflow-auto p-4 space-y-3">
      <h2 class="font-semibold text-gray-800">Rooms & places</h2>
      <p class="text-xs text-gray-500">
        Click an area to select it, then drag it to move it, or drag a corner to
        reshape it. Dragging anywhere else moves the map; hold Shift to do that
        over the selected area. The mouse wheel zooms.
      </p>
      <div class="flex gap-2">
        <button (click)="add('rect')">+ Rectangle</button
        ><button (click)="add('polygon')">+ Polygon</button>
      </div>
      <label
        >Selected area<select
          aria-label="Selected area"
          [(ngModel)]="selectedId"
        >
          <option value="">Choose an area</option>
          @for (a of draft.areas; track a.id) {
            <option [value]="a.id">{{ a.name }}</option>
          }
        </select></label
      >
      @if (selected; as a) {
        <label
          >Name<input
            aria-label="Area name"
            [ngModel]="a.name"
            (ngModelChange)="field(a, 'name', $event)"
            maxlength="100"
        /></label>
        <label
          >Type<select
            aria-label="Area type"
            [ngModel]="a.kind"
            (ngModelChange)="field(a, 'kind', $event)"
          >
            @for (k of kinds; track k) {
              <option [value]="k">{{ k }}</option>
            }
          </select></label
        >
        @if (a.shape === 'rect') {
          <div class="fields">
            @for (k of rectFields; track k) {
              <label
                >{{ k
                }}<input
                  type="number"
                  [attr.aria-label]="'Area ' + k"
                  [ngModel]="a[k]"
                  (ngModelChange)="field(a, k, $event)"
              /></label>
            }
          </div>
        } @else {
          @for (p of a.points; track $index) {
            <div class="fields">
              <label
                >Vertex {{ $index + 1 }} X<input
                  type="number"
                  [ngModel]="p.x"
                  (ngModelChange)="vertex(a, $index, 'x', $event)" /></label
              ><label
                >Y<input
                  type="number"
                  [ngModel]="p.y"
                  (ngModelChange)="vertex(a, $index, 'y', $event)"
              /></label>
            </div>
          }
          <div class="flex gap-2">
            <button (click)="addVertex(a)" [disabled]="a.points!.length >= 64">
              Add vertex</button
            ><button
              (click)="removeVertex(a)"
              [disabled]="a.points!.length <= 3"
            >
              Remove last
            </button>
          </div>
        }
        <button (click)="remove(a)" style="color:#b42318;background:#fff0ed">
          Delete area
        </button>
      }
      @if (error) {
        <p role="alert" class="text-sm text-red-700">{{ error }}</p>
      }
      <button
        (click)="save()"
        [disabled]="!dirty || saving"
        [style.opacity]="dirty && !saving ? 1 : 0.5"
      >
        {{ saving ? 'Saving…' : 'Save layout' }}
      </button>
      <p class="text-xs text-gray-500">
        {{ dirty ? 'Unsaved layout changes' : 'Layout saved' }} · Equipment
        positions save separately.
      </p>
    </aside>
  `,
})
export class FloorLayoutEditorComponent
  extends FloorZoom
  implements OnChanges, OnDestroy
{
  @Input({ required: true }) floor!: FloorPlan;
  @Output() dirtyChange = new EventEmitter<boolean>();
  @Output() saved = new EventEmitter<FloorPlan>();
  private service = inject(FloorPlanService);
  draft: FloorLayout = { version: 1, areas: [] };
  selectedId = '';
  dirty = false;
  saving = false;
  error = '';
  colors = AREA_COLORS;
  kinds = Object.keys(AREA_COLORS);
  rectFields = ['x', 'y', 'width', 'height'] as const;
  private stopDrag: (() => void) | null = null;
  @ViewChild('viewport') viewportRef?: ElementRef<HTMLElement>;
  /** All of the floor, so areas can go anywhere on it... */
  readonly view = (): FloorBox => ({
    x: 0,
    y: 0,
    width: this.floor.width,
    height: this.floor.height,
  });
  /** ...but Fit shows its areas with a margin: Level 5's fill only the east of its floor. */
  protected override frame(): FloorBox {
    const all = this.draft.areas.map((a) => this.bounds(a));
    const { width, height } = this.floor;
    const x = Math.max(0, Math.min(...all.map((b) => b.x)) - 40);
    const y = Math.max(0, Math.min(...all.map((b) => b.y)) - 40);
    const right = Math.min(width, Math.max(...all.map((b) => b.x + b.width)) + 40);
    const bottom = Math.min(height, Math.max(...all.map((b) => b.y + b.height)) + 40);
    // No areas, or numbers typed so far off the floor that nothing of them is on it
    if (!(right > x && bottom > y)) return this.view();
    return { x, y, width: right - x, height: bottom - y };
  }
  ngOnChanges(changes: SimpleChanges) {
    // The same floor comes back after a save: keep the zoom and the selection then.
    if (changes['floor'].previousValue?.id !== this.floor.id) {
      this.selectedId = '';
      requestAnimationFrame(() => this.fit()); // once this floor is on screen
    } else if (this.dirty) return; // reloaded for something else (machines, the floor's name): keep the edits
    this.draft = structuredClone(
      this.floor.layout ?? { version: 1, areas: [] },
    );
    this.dirty = false;
    this.dirtyChange.emit(false);
  }
  ngOnDestroy() {
    this.stopDrag?.();
  }
  get selected() {
    return this.draft.areas.find((a) => a.id === this.selectedId);
  }
  changed() {
    this.dirty = true;
    this.error = '';
    this.dirtyChange.emit(true);
  }
  bounds(a: FloorArea) {
    if (a.shape === 'rect')
      return { x: a.x!, y: a.y!, width: a.width!, height: a.height! };
    const ps = a.points ?? [];
    const x = Math.min(...ps.map((p) => p.x)),
      y = Math.min(...ps.map((p) => p.y));
    return {
      x,
      y,
      width: Math.max(...ps.map((p) => p.x)) - x,
      height: Math.max(...ps.map((p) => p.y)) - y,
    };
  }
  points(a: FloorArea) {
    return a.points?.map((p) => `${p.x},${p.y}`).join(' ');
  }
  /** A new 200 x 150 area, in the middle of what's on screen so it can't land out of sight. */
  add(shape: 'rect' | 'polygon') {
    const box = this.viewportRef?.nativeElement;
    const middle = (shown = 0, pan: number, size: number, floor: number) =>
      Math.max(
        0,
        Math.min(
          Math.round((shown / 2 - pan) / this.zoom() - size / 2),
          floor - size,
        ),
      );
    const x = middle(box?.clientWidth, this.pan().x, 200, this.floor.width);
    const y = middle(box?.clientHeight, this.pan().y, 150, this.floor.height);
    const a: FloorArea = {
      id: crypto.randomUUID(),
      name: 'New area',
      kind: 'room',
      shape,
      ...(shape === 'rect'
        ? { x, y, width: 200, height: 150 }
        : {
            points: [
              { x, y },
              { x: x + 200, y },
              { x: x + 100, y: y + 150 },
            ],
          }),
    };
    this.draft.areas.push(a);
    this.selectedId = a.id;
    this.changed();
  }
  field(a: FloorArea, key: string, value: unknown) {
    Object.assign(a, { [key]: value });
    this.changed();
  }
  vertex(a: FloorArea, index: number, key: 'x' | 'y', value: number) {
    a.points![index][key] = value;
    this.changed();
  }
  addVertex(a: FloorArea) {
    const first = a.points![0],
      last = a.points!.at(-1)!;
    a.points!.push({ x: (first.x + last.x) / 2, y: (first.y + last.y) / 2 });
    this.changed();
  }
  removeVertex(a: FloorArea) {
    a.points!.pop();
    this.changed();
  }
  remove(a: FloorArea) {
    this.draft.areas = this.draft.areas.filter((v) => v.id !== a.id);
    this.selectedId = '';
    this.changed();
  }
  /** A click on an area selects it, unless it's the end of a pan. */
  select(a: FloorArea) {
    if (!this.moved) this.selectedId = a.id;
  }
  /**
   * Moves or reshapes the selected area. Any other drag is left to `startPan`: the building outline and
   * its big rooms cover the floor, so if every area moved there would be nowhere to pan from.
   */
  drag(
    event: MouseEvent,
    a: FloorArea,
    mode: 'move' | 'resize' | 'vertex' = 'move',
    index = 0,
  ) {
    if (event.button !== 0 || event.shiftKey || a.id !== this.selectedId)
      return;
    event.preventDefault();
    event.stopPropagation();
    this.stopDrag?.();
    const original = structuredClone(a),
      b = this.bounds(a);
    // The floor pixel under the pointer (up to a constant), at the zoom and pan of the moment, since the
    // wheel works during a drag too. Whole pixels, so zoomed drags don't leave long decimals in the fields.
    const at = (e: MouseEvent) => ({
      x: (e.clientX - this.pan().x) / this.zoom(),
      y: (e.clientY - this.pan().y) / this.zoom(),
    });
    const from = at(event);
    const move = (e: MouseEvent) => {
      let dx = Math.round(at(e).x - from.x),
        dy = Math.round(at(e).y - from.y);
      if (mode === 'resize') {
        a.width = Math.max(
          20,
          Math.min(this.floor.width - original.x!, original.width! + dx),
        );
        a.height = Math.max(
          20,
          Math.min(this.floor.height - original.y!, original.height! + dy),
        );
      } else if (mode === 'vertex') {
        a.points![index] = {
          x: Math.max(
            0,
            Math.min(this.floor.width, original.points![index].x + dx),
          ),
          y: Math.max(
            0,
            Math.min(this.floor.height, original.points![index].y + dy),
          ),
        };
      } else {
        dx = Math.max(-b.x, Math.min(this.floor.width - b.x - b.width, dx));
        dy = Math.max(-b.y, Math.min(this.floor.height - b.y - b.height, dy));
        if (a.shape === 'rect') {
          a.x = original.x! + dx;
          a.y = original.y! + dy;
        } else
          a.points = original.points!.map((p) => ({
            x: p.x + dx,
            y: p.y + dy,
          }));
      }
      this.changed();
    };
    const stop = () => {
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', stop);
      this.stopDrag = null;
    };
    this.stopDrag = stop;
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', stop);
  }
  save() {
    this.saving = true;
    this.error = '';
    this.service.updateLayout(this.floor.id, this.draft).subscribe({
      next: (floor) => {
        this.saving = false;
        this.dirty = false;
        this.dirtyChange.emit(false);
        this.saved.emit(floor);
      },
      error: (err) => {
        this.saving = false;
        this.error =
          err.error?.detail ??
          err.error?.message ??
          'Could not save layout. Check names and geometry: all areas must fit inside this floor.';
      },
    });
  }
}
