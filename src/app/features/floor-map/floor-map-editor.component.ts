import { PhotoReviewComponent } from './photo-review.component';
import {
  FloorLayoutEditorComponent,
  AREA_COLORS,
} from './floor-layout-editor.component';
import { Observable } from 'rxjs';
import {
  Component,
  HostListener,
  inject,
  OnInit,
  DestroyRef,
  ElementRef,
  ViewChild,
  signal,
  computed,
  effect,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { MatTabsModule } from '@angular/material/tabs';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatChipsModule } from '@angular/material/chips';
import { MatDividerModule } from '@angular/material/divider';
import {
  CdkDragDrop,
  CdkDrag,
  CdkDropList,
  DragDropModule,
} from '@angular/cdk/drag-drop';
import { FloorPlanService } from '../../core/services/floor-plan.service';
import { EquipmentService } from '../../core/services/equipment.service';
import { EquipmentStatus } from '../../core/models/equipment.model';
import {
  EquipmentFormComponent,
  EquipmentFormData,
} from '../equipment/equipment-form/equipment-form.component';
import {
  COPY_STATUS,
  FloorPlan,
  FloorPlanEquipment,
  EquipmentPosition,
} from '../../core/models/floor-plan.model';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '../../shared/components/confirm-dialog/confirm-dialog.component';

interface CanvasEquipment extends FloorPlanEquipment {
  canvasX: number;
  canvasY: number;
  /** Its marker's width in floor pixels (`floorSize` is the saved one). */
  size: number;
  isDirty: boolean;
}

/** A copy's marker width in floor pixels: the default, and the backend's limits (EquipmentPlacements). */
const MARKER_SIZE = 40;
const MIN_SIZE = 20;
const MAX_SIZE = 160;

/** A floor's unsaved copies, kept in this browser until Save or Discard: `floorMap.draft.<floor id>`. */
interface Draft {
  equipment: CanvasEquipment[];
  removed: boolean;
}
const DRAFT_KEY = 'floorMap.draft.';

@Component({
  selector: 'app-floor-map-editor',
  standalone: true,
  imports: [
    CommonModule,
    PhotoReviewComponent,
    FloorLayoutEditorComponent,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatCardModule,
    MatTabsModule,
    MatInputModule,
    MatFormFieldModule,
    MatSnackBarModule,
    MatDialogModule,
    MatTooltipModule,
    MatProgressSpinnerModule,
    MatChipsModule,
    MatDividerModule,
    DragDropModule,
  ],
  template: `
    @if (review && selectedFloor(); as current) {
      <app-photo-review [floor]="current" (closeReview)="review=false;loadData()" />
    } @else {
    <div class="flex flex-col h-full">
      <!-- Header -->
      <div
        class="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-white"
      >
        <div>
          <h1 class="text-2xl font-bold text-gray-900">Floor Map Editor</h1>
          <p class="text-sm text-gray-500 mt-1">
            Edit rooms and places, then position equipment on the same floor
            plan
          </p>
        </div>
        <div class="flex items-center gap-3">
          <button
            mat-flat-button
            color="primary"
            (click)="review=true"
            [disabled]="!selectedFloor() || selectedFloor()?.illustrative || layoutDirty() || hasUnsavedChanges()"
            title="Save or discard ordinary edits before opening a photo review"
          >Photo Review</button>
          <button mat-flat-button color="primary"
            (click)="addFloor()"
            class="!rounded-lg"
          >
            <mat-icon>add</mat-icon>
            Add Floor
          </button>
        </div>
      </div>

      @if (loading()) {
        <div class="flex-1 flex items-center justify-center">
          <mat-spinner diameter="48"></mat-spinner>
        </div>
      } @else {
        <div class="flex-1 flex overflow-hidden">
          <!-- Floor tabs (left sidebar) -->
          <div class="w-56 border-r border-gray-200 bg-gray-50 flex flex-col">
            <div class="p-3 border-b border-gray-200">
              <span
                class="text-xs font-semibold text-gray-500 uppercase tracking-wider"
                >Floors</span
              >
            </div>
            <div class="flex-1 overflow-y-auto p-2 space-y-1">
              @for (floor of floors(); track floor.id) {
                <button
                  (click)="selectFloor(floor)"
                  class="w-full text-left px-3 py-2.5 rounded-lg transition-colors flex items-center justify-between group"
                  [class.bg-indigo-100]="selectedFloor()?.id === floor.id"
                  [class.text-indigo-800]="selectedFloor()?.id === floor.id"
                  [class.hover:bg-gray-100]="selectedFloor()?.id !== floor.id"
                >
                  <div>
                    <div class="font-medium text-sm">{{ floor.name }}</div>
                    <div class="text-xs text-gray-500">
                      {{ floor.equipment.length }} equipment · Floor
                      {{ floor.floorNumber }}
                    </div>
                  </div>
                  <div
                    class="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <button
                      mat-icon-button
                      class="!w-7 !h-7 !p-0.5"
                      (click)="editFloor(floor, $event)"
                      matTooltip="Edit floor"
                    >
                      <mat-icon class="!text-base">edit</mat-icon>
                    </button>
                    <button
                      mat-icon-button
                      class="!w-7 !h-7 !p-0.5"
                      (click)="deleteFloor(floor, $event)"
                      matTooltip="Delete floor"
                    >
                      <mat-icon class="!text-base text-red-500"
                        >delete</mat-icon
                      >
                    </button>
                  </div>
                </button>
              }
              @if (floors().length === 0) {
                <div class="text-center py-8 text-gray-400 text-sm">
                  No floors yet.<br />Click "Add Floor" to start.
                </div>
              }
            </div>
          </div>

          <!-- Main canvas area -->
          <div class="flex-1 flex flex-col overflow-hidden">
            @if (selectedFloor()) {
              <!-- Toolbar -->
              <div
                class="flex items-center justify-between px-4 py-2 bg-white border-b border-gray-200"
              >
                <div class="flex items-center gap-4">
                  <span class="text-sm font-semibold text-gray-700">
                    {{ selectedFloor()!.name }}
                  </span>
                  <span class="text-xs text-gray-400">
                    {{ selectedFloor()!.width }}×{{ selectedFloor()!.height }}px
                  </span>
                  @if (mode === 'equipment') {
                    <div class="flex items-center">
                      <button mat-icon-button (click)="zoomButton(1 / ZOOM_STEP)" matTooltip="Zoom out" aria-label="Zoom out">
                        <mat-icon>remove</mat-icon>
                      </button>
                      <span class="text-xs text-gray-500" data-testid="zoom-level">{{ zoomPercent() }}%</span>
                      <button mat-icon-button (click)="zoomButton(ZOOM_STEP)" matTooltip="Zoom in" aria-label="Zoom in">
                        <mat-icon>add</mat-icon>
                      </button>
                      <button mat-icon-button (click)="fit()" matTooltip="Fit the floor" aria-label="Fit the floor">
                        <mat-icon>fit_screen</mat-icon>
                      </button>
                    </div>
                  }
                </div>
                <div class="flex items-center gap-2">
                  <button
                    mat-stroked-button
                    (click)="undo()"
                    [disabled]="!history().length"
                    matTooltip="Undo (Ctrl+Z, or ⌘Z on a Mac)"
                    class="!rounded-lg !text-sm"
                  >
                    <mat-icon>undo</mat-icon>
                    Undo
                  </button>
                  @if (hasUnsavedChanges()) {
                    <span
                      class="text-xs text-amber-600 font-medium mr-2"
                      matTooltip="Kept in this browser until you save or discard them"
                      >● Unsaved changes</span
                    >
                    <button
                      mat-stroked-button
                      (click)="discardDraft()"
                      [disabled]="saving()"
                      class="!rounded-lg !text-sm"
                    >
                      Discard
                    </button>
                  }
                  <button
                    mat-flat-button
                    color="primary"
                    (click)="savePositions()"
                    [disabled]="!hasUnsavedChanges() || saving()"
                    class="!rounded-lg !text-sm"
                  >
                    @if (saving()) {
                      <mat-spinner diameter="18" class="mr-2"></mat-spinner>
                    }
                    <mat-icon>save</mat-icon>
                    Save changes
                  </button>
                </div>
              </div>

              <div class="flex gap-2 px-4 py-2 border-b bg-white">
                <button
                  mat-button
                  (click)="setMode('equipment')"
                  [class.bg-green-100]="mode === 'equipment'"
                >
                  Equipment positions
                </button>
                <button
                  mat-button
                  (click)="setMode('areas')"
                  [class.bg-green-100]="mode === 'areas'"
                >
                  Rooms & places
                </button>
              </div>
              @if (mode === 'areas') {
                <app-floor-layout-editor
                  [floor]="selectedFloor()!"
                  (dirtyChange)="layoutDirty.set($event)"
                  (saved)="layoutSaved($event)"
                />
              }
              <div
                class="flex-1 flex overflow-hidden"
                [class.hidden]="mode === 'areas'"
              >
                <!-- Canvas: the wheel or a trackpad pinch zooms, dragging the background pans -->
                <div
                  class="flex-1 relative overflow-hidden bg-gray-100 cursor-grab"
                  #canvasContainer
                  [style.cursor]="stamp() ? 'crosshair' : null"
                  (wheel)="onWheel($event)"
                  (mousedown)="startPan($event)"
                  (click)="onCanvasClick($event)"
                >
                  <div
                    class="absolute bg-white border-2 border-dashed border-gray-300 rounded-xl"
                    style="left: 0; top: 0; transform-origin: 0 0"
                    [style.transform]="'translate(' + pan().x + 'px, ' + pan().y + 'px) scale(' + zoom() + ')'"
                    [style.width.px]="view().width"
                    [style.height.px]="view().height"
                    #canvas
                    (drop)="onCanvasDrop($event)"
                    (dragover)="onCanvasDragOver($event)"
                  >
                    <svg
                      class="absolute inset-0 pointer-events-none"
                      [attr.width]="view().width"
                      [attr.height]="view().height"
                      [attr.viewBox]="viewBox()"
                    >
                      @for (
                        area of selectedFloor()!.layout?.areas;
                        track area.id
                      ) {
                        @if (area.shape === 'rect') {
                          <rect
                            [attr.x]="area.x"
                            [attr.y]="area.y"
                            [attr.width]="area.width"
                            [attr.height]="area.height"
                            [attr.fill]="areaColors[area.kind]"
                            stroke="#C5D0CA"
                            stroke-width="2"
                            rx="8"
                          />
                          <text
                            [attr.x]="area.x! + area.width! / 2"
                            [attr.y]="area.y! + 26"
                            text-anchor="middle"
                            fill="#4A5D53"
                            font-size="18"
                          >
                            {{ area.name }}
                          </text>
                        } @else {
                          <polygon
                            [attr.points]="polygonPoints(area)"
                            [attr.fill]="areaColors[area.kind]"
                            stroke="#C5D0CA"
                            stroke-width="2"
                          />
                          @if (area.kind !== 'void') {
                            <text
                              [attr.x]="labelAt(area).x"
                              [attr.y]="labelAt(area).y"
                              text-anchor="middle"
                              fill="#4A5D53"
                              font-size="18"
                            >
                              {{ area.name }}
                            </text>
                          }
                        }
                      }
                    </svg>
                    <!-- Grid lines -->
                    <svg
                      class="absolute inset-0 pointer-events-none"
                      [attr.width]="view().width"
                      [attr.height]="view().height"
                      [attr.viewBox]="viewBox()"
                    >
                      @for (i of gridLinesV(); track i) {
                        <line
                          [attr.x1]="i"
                          y1="0"
                          [attr.x2]="i"
                          [attr.y2]="selectedFloor()!.height"
                          stroke="#f0f0f0"
                          stroke-width="0.5"
                        />
                      }
                      @for (i of gridLinesH(); track i) {
                        <line
                          x1="0"
                          [attr.y1]="i"
                          [attr.x2]="selectedFloor()!.width"
                          [attr.y2]="i"
                          stroke="#f0f0f0"
                          stroke-width="0.5"
                        />
                      }
                    </svg>

                    <!-- Placed equipment markers -->
                    @for (eq of canvasEquipment(); track eq.id) {
                      <div
                        class="absolute cursor-grab active:cursor-grabbing select-none group"
                        [style.left.px]="eq.canvasX - view().x - eq.size / 2"
                        [style.top.px]="eq.canvasY - view().y - eq.size / 2"
                        (mousedown)="startDragOnCanvas($event, eq)"
                        (click)="$event.stopPropagation()"
                        (contextmenu)="$event.ctrlKey ? $event.preventDefault() : null"
                      >
                        <!-- On a Mac Ctrl-click is a right click: no menu, so Ctrl-drag resizes there too -->
                        <div class="relative">
                          <div
                            class="rounded-full flex items-center justify-center text-white text-xs font-bold shadow-md transition-transform group-hover:scale-110"
                            [style.width.px]="eq.size"
                            [style.height.px]="eq.size"
                            [class.animate-pulse]="focusedId() === eq.id"
                            [class.bg-green-500]="eq.status === 'Available'"
                            [class.bg-red-500]="eq.status === 'In Use'"
                            [class.bg-orange-500]="eq.status === 'Reserved'"
                            [class.bg-gray-500]="eq.status === 'Out of Order'"
                            [class.ring-2]="eq.isDirty"
                            [class.ring-amber-400]="eq.isDirty"
                            [style.background-color]="eq.copy ? '#57718B' : null"
                            [style.outline]="selectedId() === eq.id ? '3px solid #4F46E5' : null"
                            [style.outline-offset.px]="3"
                            [attr.data-testid]="selectedId() === eq.id ? 'selected-copy' : null"
                          >
                            <!-- Box as big as the glyph: a mat-icon stays 24 px with its glyph at the left, so a smaller font sits off centre -->
                            <mat-icon
                              [style.font-size.px]="eq.size * 0.4"
                              [style.width.px]="eq.size * 0.4"
                              [style.height.px]="eq.size * 0.4"
                              >fitness_center</mat-icon
                            >
                          </div>
                          <!-- The name shows on hover, and stays shown on the machine a search jumped to -->
                          <div
                            class="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap
                                      bg-gray-800 text-white text-[10px] px-1.5 py-0.5 rounded
                                      group-hover:opacity-100 transition-opacity pointer-events-none"
                            [class.opacity-0]="focusedId() !== eq.id"
                            [attr.data-testid]="focusedId() === eq.id ? 'found-equipment' : null"
                          >
                            {{ eq.name }}
                          </div>
                          <!-- Remove from floor button -->
                          <button
                            class="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white rounded-full
                                   flex items-center justify-center opacity-0 group-hover:opacity-100
                                   transition-opacity text-[10px] leading-none cursor-pointer"
                            (click)="removeFromFloor(eq, $event)"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    }

                    <!-- Drop zone hint -->
                    @if (canvasEquipment().length === 0) {
                      <div
                        class="absolute inset-0 flex items-center justify-center text-gray-400 pointer-events-none"
                      >
                        <div class="text-center">
                          <mat-icon class="!text-5xl !w-12 !h-12 mb-2"
                            >drag_indicator</mat-icon
                          >
                          <p class="text-sm">
                            Drag equipment from the sidebar<br />to place them
                            on this floor
                          </p>
                        </div>
                      </div>
                    }
                  </div>
                </div>

                <!-- Equipment sidebar (right) -->
                <div
                  class="w-64 border-l border-gray-200 bg-white flex flex-col"
                  #sidebar
                >
                  <div class="p-3 border-b border-gray-200">
                    <input
                      type="search"
                      class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg"
                      placeholder="Search equipment"
                      aria-label="Search equipment"
                      [ngModel]="query()"
                      (ngModelChange)="search($event)"
                      (keydown.enter)="focusFirstMatch()"
                    />
                    <!-- The size of the selected copy: the buttons do what Ctrl-drag does, without dragging -->
                    @if (selectedCopy(); as sel) {
                      <div class="mt-2 flex items-center gap-1 text-xs text-gray-600" data-testid="copy-size">
                        <span class="flex-1 truncate" [title]="sel.name">{{ sel.name }}</span>
                        <button
                          type="button"
                          class="w-6 h-6 rounded border border-gray-200 hover:bg-gray-100 disabled:opacity-60"
                          aria-label="Smaller"
                          data-testid="size-down"
                          [disabled]="sel.size <= minSize"
                          (click)="resizeBy(-10)"
                        >
                          −
                        </button>
                        <span class="w-10 text-center" aria-live="polite" data-testid="size-value">{{ percent(sel) }}%</span>
                        <button
                          type="button"
                          class="w-6 h-6 rounded border border-gray-200 hover:bg-gray-100 disabled:opacity-60"
                          aria-label="Bigger"
                          data-testid="size-up"
                          [disabled]="sel.size >= maxSize"
                          (click)="resizeBy(10)"
                        >
                          +
                        </button>
                      </div>
                      <!-- What the copy is: another machine type (saved on Save), or its machine's details (saved at once) -->
                      <div class="mt-2 flex items-center gap-1 text-xs">
                        <select
                          class="flex-1 min-w-0 px-2 py-1 border border-gray-200 rounded bg-white"
                          aria-label="Machine type"
                          data-testid="copy-type"
                          [ngModel]="sel.typeId ?? sel.id"
                          (ngModelChange)="changeType($event)"
                        >
                          @for (type of unassignedEquipment(); track type.id) {
                            <option [ngValue]="type.id">{{ type.name }}</option>
                          }
                        </select>
                        <button
                          type="button"
                          class="px-2 py-1 rounded border border-gray-200 hover:bg-gray-100 whitespace-nowrap"
                          data-testid="edit-type"
                          (click)="editType(sel)"
                        >
                          Edit type
                        </button>
                      </div>
                    }
                  </div>
                  <div class="flex-1 overflow-y-auto p-2 space-y-1">
                    <!-- Searching: machines already on a floor come first; clicking one shows it on the map -->
                    @if (query().trim()) {
                      <div class="px-2 pt-2">
                        <span
                          class="text-xs font-semibold text-gray-500 uppercase tracking-wider"
                          >On the map</span
                        >
                        <span class="text-xs text-gray-400 ml-1"
                          >({{ placedMatches().length }})</span
                        >
                      </div>
                      @for (match of placedMatches(); track match.eq.id) {
                        <button
                          type="button"
                          class="w-full text-left flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-50
                                 hover:bg-gray-100 transition-colors border border-transparent hover:border-gray-200"
                          data-testid="search-result"
                          (click)="focusEquipment(match.eq, match.floor)"
                        >
                          <mat-icon class="!text-base text-gray-500">place</mat-icon>
                          <div class="flex-1 min-w-0">
                            <div class="text-sm font-medium text-gray-800 truncate">
                              {{ match.eq.name }}
                            </div>
                            <div class="text-[10px] text-gray-400">
                              {{ match.eq.code }} · {{ match.floor.name }}
                            </div>
                          </div>
                        </button>
                      }
                      @if (placedMatches().length === 0) {
                        <div class="px-2 text-xs text-gray-400">None placed yet</div>
                      }
                    }
                    <div class="px-2 pt-2">
                      <div class="flex items-center justify-between">
                        <span>
                          <span
                            class="text-xs font-semibold text-gray-500 uppercase tracking-wider"
                          >
                            Equipment catalog
                          </span>
                          <span class="text-xs text-gray-400 ml-1"
                            >({{ shownUnassigned().length }})</span
                          >
                        </span>
                        <button mat-button color="primary" data-testid="add-type" (click)="addType()">
                          <mat-icon>add</mat-icon>
                          Add type
                        </button>
                      </div>
                      @if (stamp(); as type) {
                        <div class="text-xs text-amber-600 font-medium" data-testid="stamp-hint">
                          Click the floor to add {{ type.name }} · Esc to stop
                        </div>
                      } @else {
                        <div class="text-[10px] text-gray-400">
                          Drag onto the floor, or click to add copies one click at a time.
                          Select a copy: Delete removes it, Ctrl+D duplicates it, Ctrl-drag resizes it,
                          or drag it back here.
                        </div>
                      }
                    </div>
                    @for (eq of shownUnassigned(); track eq.id) {
                      <div
                        class="flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-50 cursor-grab
                               hover:bg-gray-100 transition-colors border border-transparent hover:border-gray-200"
                        draggable="true"
                        [class.bg-indigo-100]="stamp()?.id === eq.id"
                        (dragstart)="onSidebarDragStart($event, eq)"
                        (click)="toggleStamp(eq)"
                      >
                        <div
                          class="w-6 h-6 rounded-full flex items-center justify-center text-white text-[10px]"
                          [class.bg-green-500]="eq.status === 'Available'"
                          [class.bg-red-500]="eq.status === 'In Use'"
                          [class.bg-orange-500]="eq.status === 'Reserved'"
                        >
                          <mat-icon style="font-size: 12px; width: 12px; height: 12px">fitness_center</mat-icon>
                        </div>
                        <div class="flex-1 min-w-0">
                          <div
                            class="text-sm font-medium text-gray-800 truncate"
                          >
                            {{ eq.name }}
                          </div>
                          <div class="text-[10px] text-gray-400">
                            {{ eq.code }}
                          </div>
                        </div>
                      </div>
                    }
                    @if (unassignedEquipment().length === 0) {
                      <div class="text-center py-6 text-gray-400 text-xs">
                        No equipment yet
                      </div>
                    } @else if (shownUnassigned().length === 0) {
                      <div class="px-2 text-xs text-gray-400">No equipment matches</div>
                    }
                  </div>
                </div>
              </div>
            } @else {
              <div
                class="flex-1 flex items-center justify-center text-gray-400"
              >
                <div class="text-center">
                  <mat-icon class="!text-6xl !w-16 !h-16 mb-3 text-gray-300"
                    >layers</mat-icon
                  >
                  <p class="text-lg font-medium text-gray-500">
                    Select a floor to edit
                  </p>
                  <p class="text-sm mt-1">
                    Or create a new floor to get started
                  </p>
                </div>
              </div>
            }
          </div>
        </div>
      }
    </div>

    <!-- Inline edit dialog overlay -->
    @if (editingFloor()) {
      <div
        class="fixed inset-0 bg-black/40 z-50 flex items-center justify-center"
        (click)="cancelEditFloor()"
      >
        <div
          class="bg-white rounded-xl shadow-2xl p-6 w-96"
          (click)="$event.stopPropagation()"
        >
          <h2 class="text-lg font-bold text-gray-900 mb-4">
            {{ editingFloor()!.id ? 'Edit Floor' : 'New Floor' }}
          </h2>
          <div class="space-y-4">
            <mat-form-field class="w-full" appearance="outline">
              <mat-label>Floor Name</mat-label>
              <input
                matInput
                [(ngModel)]="editForm.name"
                placeholder="e.g. Ground Floor"
              />
            </mat-form-field>
            <mat-form-field class="w-full" appearance="outline">
              <mat-label>Floor Number</mat-label>
              <input
                matInput
                type="number"
                [(ngModel)]="editForm.floorNumber"
                min="1"
              />
            </mat-form-field>
            <div class="flex gap-3">
              <mat-form-field class="flex-1" appearance="outline">
                <mat-label>Width (px)</mat-label>
                <input
                  matInput
                  type="number"
                  [(ngModel)]="editForm.width"
                  min="400"
                  max="2000"
                />
              </mat-form-field>
              <mat-form-field class="flex-1" appearance="outline">
                <mat-label>Height (px)</mat-label>
                <input
                  matInput
                  type="number"
                  [(ngModel)]="editForm.height"
                  min="300"
                  max="1500"
                />
              </mat-form-field>
            </div>
          </div>
          <div class="flex justify-end gap-3 mt-6">
            <button mat-button (click)="cancelEditFloor()">Cancel</button>
            <button
              mat-flat-button
              color="primary"
              (click)="saveFloor()"
              [disabled]="!editForm.name"
            >
              {{ editingFloor()!.id ? 'Update' : 'Create' }}
            </button>
          </div>
        </div>
      </div>
    }
  }
  `,
})
export class FloorMapEditorComponent implements OnInit {
  review = false;
  mode: 'areas' | 'equipment' = 'equipment';
  areaColors = AREA_COLORS;
  layoutDirty = signal(false);
  polygonPoints(area: import('../../core/models/floor-plan.model').FloorArea) {
    return area.points?.map((p) => `${p.x},${p.y}`).join(' ');
  }
  /** Where a polygon's name goes: the average of its corners (inside for the building's rooms). */
  labelAt(area: import('../../core/models/floor-plan.model').FloorArea) {
    const points = area.points ?? [];
    const mean = (k: 'x' | 'y') => points.reduce((sum, p) => sum + p[k], 0) / points.length;
    return { x: mean('x'), y: mean('y') };
  }
  layoutSaved(floor: FloorPlan) {
    this.selectedFloor.set(floor);
    this.floors.update((list) =>
      list.map((f) => (f.id === floor.id ? floor : f)),
    );
    this.layoutDirty.set(false);
  }
  setMode(mode: 'areas' | 'equipment') {
    if (this.mode === mode) return;
    if (this.layoutDirty()) {
      this.confirmDiscard().subscribe((ok) => {
        if (ok) {
          this.layoutDirty.set(false);
          this.mode = mode;
          if (mode === 'equipment') this.fitSoon();
        }
      });
    } else {
      this.mode = mode;
      if (mode === 'equipment') this.fitSoon();
    }
  }
  private confirmDiscard(): Observable<boolean> {
    return this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: 'Discard unsaved changes?',
          message: 'Changes on this floor have not been saved.',
          confirmText: 'Discard changes',
          confirmColor: 'warn',
        } as ConfirmDialogData,
      })
      .afterClosed();
  }
  /** Machine changes stay in the floor's draft, so only unsaved room edits ask before leaving. */
  canDeactivate(): boolean | Observable<boolean> {
    return this.layoutDirty() ? this.confirmDiscard() : true;
  }
  @HostListener('window:beforeunload', ['$event']) beforeUnload(
    event: BeforeUnloadEvent,
  ) {
    if (this.layoutDirty()) {
      event.preventDefault();
      event.returnValue = '';
    }
  }
  private floorPlanService = inject(FloorPlanService);
  private equipmentService = inject(EquipmentService);
  private snackBar = inject(MatSnackBar);
  private dialog = inject(MatDialog);
  private destroyRef = inject(DestroyRef);

  loading = signal(true);
  saving = signal(false);
  floors = signal<FloorPlan[]>([]);
  selectedFloor = signal<FloorPlan | null>(null);
  unassignedEquipment = signal<FloorPlanEquipment[]>([]);
  canvasEquipment = signal<CanvasEquipment[]>([]);
  editingFloor = signal<Partial<FloorPlan> | null>(null);

  editForm = { name: '', floorNumber: 1, width: 800, height: 600 };

  private draggingEquipment: FloorPlanEquipment | null = null;
  private dragOffsetX = 0;
  private dragOffsetY = 0;
  private activeDragEq: CanvasEquipment | null = null;

  gridLinesV = computed(() => {
    const floor = this.selectedFloor();
    if (!floor) return [];
    const lines = [];
    for (let i = 50; i < floor.width; i += 50) lines.push(i);
    return lines;
  });

  gridLinesH = computed(() => {
    const floor = this.selectedFloor();
    if (!floor) return [];
    const lines = [];
    for (let i = 50; i < floor.height; i += 50) lines.push(i);
    return lines;
  });

  /**
   * The part of the floor the map shows: its rooms and saved machines with a margin, or all of it when it
   * has no rooms. Level 5's building fills only the east of its canvas, which it shares with the other
   * levels because the app turns pixels into metres from one building corner. Spots stay in floor pixels.
   */
  view = computed(() => {
    const floor = this.selectedFloor();
    if (!floor) return { x: 0, y: 0, width: 0, height: 0 };
    const xs: number[] = [];
    const ys: number[] = [];
    const add = (x: number, y: number, by: number) => {
      xs.push(x - by, x + by);
      ys.push(y - by, y + by);
    };
    for (const a of floor.layout?.areas ?? []) {
      if (a.shape === 'rect') {
        add(a.x!, a.y!, 40);
        add(a.x! + a.width!, a.y! + a.height!, 40);
      } else a.points?.forEach((p) => add(p.x, p.y, 40));
    }
    if (!xs.length) return { x: 0, y: 0, width: floor.width, height: floor.height };
    // Half a marker: the gap a drag keeps from the edge, so saving a machine there doesn't widen the view
    for (const eq of floor.equipment)
      if (eq.floorX != null && eq.floorY != null) add(eq.floorX, eq.floorY, (eq.floorSize ?? MARKER_SIZE) / 2);
    const x = Math.max(0, Math.min(...xs));
    const y = Math.max(0, Math.min(...ys));
    return {
      x,
      y,
      width: Math.min(floor.width, Math.max(...xs)) - x,
      height: Math.min(floor.height, Math.max(...ys)) - y,
    };
  });
  viewBox = computed(() => {
    const v = this.view();
    return `${v.x} ${v.y} ${v.width} ${v.height}`;
  });

  /** A saved copy was removed, so the floor needs saving even with nothing else changed. */
  removedUnsaved = signal(false);

  hasUnsavedChanges = computed(() => {
    return this.removedUnsaved() || this.canvasEquipment().some((e) => e.isDirty);
  });

  // --- Draft: the floor's unsaved copies, in this browser, from its first change until Save or Discard ---

  /** Keeps the shown floor's draft in step: written while it has unsaved changes, removed once it has none. */
  private keepDraft = effect(() => this.writeDraft());

  private writeDraft() {
    const floor = this.selectedFloor();
    if (!floor) return;
    if (!this.hasUnsavedChanges()) return localStorage.removeItem(DRAFT_KEY + floor.id);
    const draft: Draft = { equipment: this.canvasEquipment(), removed: this.removedUnsaved() };
    localStorage.setItem(DRAFT_KEY + floor.id, JSON.stringify(draft));
  }

  private readDraft(floorId: number): Draft | null {
    try {
      return JSON.parse(localStorage.getItem(DRAFT_KEY + floorId) ?? 'null');
    } catch {
      return null;
    }
  }

  /** Throws the floor's unsaved changes away, after asking, and shows what the database has. */
  discardDraft() {
    const floor = this.selectedFloor();
    if (!floor) return;
    this.confirmDiscard().subscribe((ok) => {
      if (!ok) return;
      localStorage.removeItem(DRAFT_KEY + floor.id);
      this.applyFloor(this.floors().find((f) => f.id === floor.id) ?? floor);
    });
  }

  @ViewChild('canvas') canvasRef!: ElementRef<HTMLDivElement>;
  @ViewChild('canvasContainer') viewportRef?: ElementRef<HTMLDivElement>;
  @ViewChild('sidebar') sidebarRef?: ElementRef<HTMLDivElement>;

  // --- Zoom and pan (the canvas is scaled by `zoom`, then moved by `pan` inside the viewport) ---

  readonly ZOOM_STEP = 1.25;
  zoom = signal(1);
  pan = signal({ x: 0, y: 0 });
  // Not the number pipe: its locale code lands in the shared initial chunk (bundle budget).
  zoomPercent = computed(() => Math.round(this.zoom() * 100));

  /** Scales by `factor` (from Fit up to 400%) keeping the viewport point (x, y) still. */
  zoomAt(factor: number, x: number, y: number) {
    const z = this.zoom();
    // Never smaller than Fit, so zooming out always ends with the whole floor in view.
    const next = Math.min(4, Math.max(Math.min(this.fitZoom() || 0.1, 4), z * factor));
    const p = this.pan();
    this.zoom.set(next);
    this.setPan(x - ((x - p.x) * next) / z, y - ((y - p.y) * next) / z);
  }

  /** Moves the canvas without losing it: a side bigger than the viewport keeps covering it, a smaller one stays inside. */
  private setPan(x: number, y: number) {
    const v = this.view();
    const box = this.viewportRef?.nativeElement;
    if (!v.width || !box?.clientWidth || !box.clientHeight) return this.pan.set({ x, y });
    const keep = (p: number, room: number) => Math.min(Math.max(p, Math.min(0, room)), Math.max(0, room));
    const z = this.zoom();
    this.pan.set({
      x: keep(x, box.clientWidth - v.width * z),
      y: keep(y, box.clientHeight - v.height * z),
    });
  }

  zoomButton(factor: number) {
    const box = this.viewportRef?.nativeElement;
    this.zoomAt(factor, (box?.clientWidth ?? 0) / 2, (box?.clientHeight ?? 0) / 2);
  }

  /** Mouse wheel, or a trackpad pinch (which browsers send as a wheel event with ctrlKey). */
  onWheel(event: WheelEvent) {
    event.preventDefault(); // no page scroll, and no browser zoom on ctrl+wheel/pinch
    const dy = event.deltaMode === 1 ? event.deltaY * 33 : event.deltaY; // Firefox counts lines
    const rect = this.viewportRef!.nativeElement.getBoundingClientRect();
    this.zoomAt(
      Math.exp(-dy * (event.ctrlKey ? 0.01 : 0.002)),
      event.clientX - rect.left,
      event.clientY - rect.top,
    );
  }

  startPan(event: MouseEvent) {
    if (event.button !== 0) return;
    event.preventDefault(); // don't select the room labels while dragging
    const start = { x: event.clientX - this.pan().x, y: event.clientY - this.pan().y };
    this.moved = false;
    const onMove = (e: MouseEvent) => {
      this.moved ||= Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) > 3;
      this.setPan(e.clientX - start.x, e.clientY - start.y);
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  /** Shows the whole floor, centred. Does nothing while the viewport is hidden (Rooms & places). */
  fit() {
    const z = this.fitZoom();
    if (!z) return;
    const box = this.viewportRef!.nativeElement;
    const v = this.view();
    this.zoom.set(z);
    this.pan.set({
      x: (box.clientWidth - v.width * z) / 2,
      y: (box.clientHeight - v.height * z) / 2,
    });
  }

  /** The zoom that shows the whole floor with a small margin, or 0 while the viewport is hidden. */
  private fitZoom() {
    const v = this.view();
    const box = this.viewportRef?.nativeElement;
    if (!v.width || !v.height || !box?.clientWidth || !box.clientHeight) return 0;
    return Math.min(box.clientWidth / v.width, box.clientHeight / v.height) * 0.95;
  }

  /** After the next render, once the viewport for this floor is on screen. */
  private fitSoon() {
    requestAnimationFrame(() => {
      this.fit();
      if (this.pendingFocus !== null) this.centerOn(this.pendingFocus);
      this.pendingFocus = null;
    });
  }

  // --- Search: find a machine to place, or jump to one already on a floor ---

  query = signal('');
  /** The machine a search last jumped to: its marker pulses and shows its name. */
  focusedId = signal<number | null>(null);
  private pendingFocus: number | null = null;

  private matchesQuery(eq: FloorPlanEquipment) {
    const q = this.query().trim().toLowerCase();
    return !q || [eq.name, eq.code].some((text) => text?.toLowerCase().includes(q));
  }

  shownUnassigned = computed(() =>
    this.unassignedEquipment().filter((eq) => this.matchesQuery(eq)),
  );

  /** Matching machines on every floor (this floor as it is being edited, unsaved moves included). */
  placedMatches = computed(() => {
    if (!this.query().trim()) return [];
    const current = this.selectedFloor()?.id;
    return this.floors().flatMap((floor) =>
      (floor.id === current ? this.canvasEquipment() : floor.equipment)
        .filter((eq) => this.matchesQuery(eq))
        .map((eq) => ({ eq, floor })),
    );
  });

  search(text: string) {
    this.query.set(text);
    if (!text.trim()) this.focusedId.set(null);
  }

  focusFirstMatch() {
    const first = this.placedMatches()[0];
    if (first) this.focusEquipment(first.eq, first.floor);
  }

  /** Shows the machine close up in the middle of the map, switching to its floor first. */
  focusEquipment(eq: FloorPlanEquipment, floor: FloorPlan) {
    if (floor.id === this.selectedFloor()?.id) return this.centerOn(eq.id);
    this.pendingFocus = eq.id; // the fit after the floor switch centres on it
    this.selectFloor(floor);
  }

  private centerOn(id: number) {
    const eq = this.canvasEquipment().find((e) => e.id === id);
    const box = this.viewportRef?.nativeElement;
    if (!eq || !box) return;
    const z = Math.max(this.zoom(), 1.5); // close enough to see which room it's in
    this.zoom.set(z);
    const v = this.view();
    this.setPan(box.clientWidth / 2 - (eq.canvasX - v.x) * z, box.clientHeight / 2 - (eq.canvasY - v.y) * z);
    this.focusedId.set(id);
  }

  ngOnInit() {
    this.loadData();
  }

  loadData() {
    this.loading.set(true);
    this.floorPlanService
      .getAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (floors) => {
          this.floors.set(floors);
          if (floors.length > 0 && !this.selectedFloor()) {
            const requested = new URLSearchParams(window.location.search).get('review');
            const reviewFloor = floors.find(f => !f.illustrative && String(f.floorNumber) === requested);
            this.selectFloor(reviewFloor ?? floors[0]);
            this.review = !!reviewFloor && !this.hasUnsavedChanges();
          } else if (this.selectedFloor()) {
            const updated = floors.find(
              (f) => f.id === this.selectedFloor()!.id,
            );
            if (updated) this.selectFloor(updated);
          }
          this.loadUnassigned();
        },
        error: () => {
          this.snackBar.open('Failed to load floor plans', 'Close', {
            duration: 3000,
          });
          this.loading.set(false);
        },
      });
  }

  loadUnassigned() {
    this.floorPlanService
      .getUnassignedEquipment()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (eq) => {
          this.unassignedEquipment.set(eq);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
        },
      });
  }

  /** A new machine type, from the Equipment page's form. Only the catalog reloads, so the floor keeps its changes. */
  addType() {
    this.dialog
      .open(EquipmentFormComponent, { data: {} as EquipmentFormData, width: '480px' })
      .afterClosed()
      .subscribe((form) => {
        if (!form) return;
        this.equipmentService
          .create(form)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (eq) => {
              this.snackBar.open(`${eq.name} added to the catalog`, undefined, { duration: 2000 });
              this.loadUnassigned();
            },
            error: () => this.snackBar.open('Failed to add equipment', 'Dismiss', { duration: 3000 }),
          });
      });
  }

  selectFloor(floor: FloorPlan) {
    if (floor.id !== this.selectedFloor()?.id && this.layoutDirty()) {
      this.confirmDiscard().subscribe((ok) => {
        if (ok) this.applyFloor(floor);
      });
      return;
    }
    this.applyFloor(floor);
  }
  private applyFloor(floor: FloorPlan) {
    // A reload after saving re-applies the same floor; keep the admin's zoom then.
    if (floor.id !== this.selectedFloor()?.id) {
      this.writeDraft(); // the floor being left, in case its last change hasn't reached the draft yet
      this.fitSoon();
    }
    this.focusedId.set(null);
    this.layoutDirty.set(false);
    this.history.set([]);
    this.selectedId.set(null);
    this.selectedFloor.set(floor);
    const draft = this.readDraft(floor.id);
    if (draft) {
      this.removedUnsaved.set(draft.removed);
      this.canvasEquipment.set(draft.equipment.map((eq) => ({ ...eq, size: eq.size ?? MARKER_SIZE }))); // drafts from before sizes
      this.snackBar.open(`Restored your unsaved changes on ${floor.name}`, 'Close', { duration: 4000 });
      return;
    }
    this.removedUnsaved.set(false);
    const v = this.view();
    this.canvasEquipment.set(
      floor.equipment.map((eq) => ({
        ...eq,
        canvasX: eq.floorX ?? v.x + v.width / 2,
        canvasY: eq.floorY ?? v.y + v.height / 2,
        size: eq.floorSize ?? MARKER_SIZE,
        isDirty: false,
      })),
    );
  }

  addFloor() {
    this.editForm = {
      name: '',
      floorNumber: this.floors().length + 1,
      width: 800,
      height: 600,
    };
    this.editingFloor.set({ id: 0 } as any);
  }

  editFloor(floor: FloorPlan, event: Event) {
    event.stopPropagation();
    this.editForm = {
      name: floor.name,
      floorNumber: floor.floorNumber,
      width: floor.width,
      height: floor.height,
    };
    this.editingFloor.set(floor);
  }

  cancelEditFloor() {
    this.editingFloor.set(null);
  }

  saveFloor() {
    const editing = this.editingFloor();
    if (!editing) return;

    const body = {
      name: this.editForm.name,
      floorNumber: this.editForm.floorNumber,
      width: this.editForm.width,
      height: this.editForm.height,
    };

    if (editing.id && editing.id > 0) {
      this.floorPlanService
        .update(editing.id, body)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => {
            this.snackBar.open('Floor updated', 'Close', { duration: 2000 });
            this.editingFloor.set(null);
            this.loadData();
          },
          error: () =>
            this.snackBar.open('Failed to update floor', 'Close', {
              duration: 3000,
            }),
        });
    } else {
      this.floorPlanService
        .create(body)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (created) => {
            this.snackBar.open('Floor created', 'Close', { duration: 2000 });
            this.editingFloor.set(null);
            this.loadData();
            // Auto-select the new floor
            setTimeout(() => this.selectFloor(created), 100);
          },
          error: () =>
            this.snackBar.open('Failed to create floor', 'Close', {
              duration: 3000,
            }),
        });
    }
  }

  deleteFloor(floor: FloorPlan, event: Event) {
    event.stopPropagation();
    const ref = this.dialog.open(ConfirmDialogComponent, {
      data: {
        title: 'Delete Floor',
        message: `Delete "${floor.name}"? The machines placed on it come off the map.`,
        confirmText: 'Delete',
        confirmColor: 'warn',
      } as ConfirmDialogData,
    });
    ref.afterClosed().subscribe((confirmed) => {
      if (confirmed) {
        this.floorPlanService
          .delete(floor.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.snackBar.open('Floor deleted', 'Close', { duration: 2000 });
              if (this.selectedFloor()?.id === floor.id) {
                this.selectedFloor.set(null);
                this.canvasEquipment.set([]);
              }
              this.loadData();
            },
            error: () =>
              this.snackBar.open('Failed to delete floor', 'Close', {
                duration: 3000,
              }),
          });
      }
    });
  }

  // --- Drag from sidebar onto canvas ---

  onSidebarDragStart(event: DragEvent, eq: FloorPlanEquipment) {
    this.draggingEquipment = eq;
    event.dataTransfer?.setData('text/plain', String(eq.id));
  }

  onCanvasDragOver(event: DragEvent) {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
  }

  onCanvasDrop(event: DragEvent) {
    event.preventDefault();
    if (!this.draggingEquipment || !this.canvasRef) return;

    const { x, y } = this.floorPoint(event);
    const eq = this.draggingEquipment;
    this.draggingEquipment = null;
    this.addCopy(eq, x, y);
  }

  /** The floor pixel under the pointer. */
  private floorPoint(event: MouseEvent) {
    const rect = this.canvasRef.nativeElement.getBoundingClientRect();
    const v = this.view();
    return {
      x: (event.clientX - rect.left) / this.zoom() + v.x,
      y: (event.clientY - rect.top) / this.zoom() + v.y,
    };
  }

  /** Keeps a marker `size` wide inside the shown part of the floor. */
  private clampToView(x: number, y: number, size = MARKER_SIZE) {
    const v = this.view();
    const half = size / 2;
    return {
      canvasX: Math.max(v.x + half, Math.min(x, v.x + v.width - half)),
      canvasY: Math.max(v.y + half, Math.min(y, v.y + v.height - half)),
    };
  }

  // --- Machines are a catalog, and the floor holds numbered copies of them ---

  /** The catalog machine stamp mode adds on each click of the floor. */
  stamp = signal<FloorPlanEquipment | null>(null);
  /** The copy Delete, Ctrl+D and the size buttons act on. */
  selectedId = signal<number | null>(null);
  selectedCopy = computed(() => this.canvasEquipment().find((e) => e.id === this.selectedId()) ?? null);
  readonly minSize = MIN_SIZE;
  readonly maxSize = MAX_SIZE;
  /** Whether the last pan or machine drag moved, so the click that ends it doesn't stamp. */
  private moved = false;

  toggleStamp(type: FloorPlanEquipment) {
    this.stamp.set(this.stamp()?.id === type.id ? null : type);
  }

  onCanvasClick(event: MouseEvent) {
    if (this.moved) return;
    const type = this.stamp();
    if (!type) return this.selectedId.set(null);
    const { x, y } = this.floorPoint(event);
    this.addCopy(type, x, y);
  }

  /**
   * Adds a copy of `type` (a catalog machine, or a copy to duplicate) at floor pixel (x, y), numbered
   * with the smallest number that type has free on any floor (saved, or in another floor's draft), and
   * selects it. Ids mirror the backend's (EquipmentPlacements.copyId), so a saved copy keeps its id.
   */
  private addCopy(type: FloorPlanEquipment, x: number, y: number) {
    this.record();
    const typeId = type.typeId ?? type.id;
    const current = this.selectedFloor()!.id;
    const copy = this.freeCopy(typeId);
    const size = (type as Partial<CanvasEquipment>).size ?? MARKER_SIZE; // a duplicate keeps its size
    const copyEq: CanvasEquipment = {
      ...type,
      id: -(typeId * 1000 + copy),
      typeId,
      copy,
      name: `${type.copy ? type.name.replace(/ #\d+$/, '') : type.name} #${copy}`,
      status: COPY_STATUS,
      floorX: null,
      floorY: null,
      floorPlanId: current,
      size,
      ...this.clampToView(x, y, size),
      isDirty: true,
    };
    this.canvasEquipment.update((list) => [...list, copyEq]);
    this.selectedId.set(copyEq.id);
  }

  /** The smallest number machine `typeId` has free on any floor: saved, in another floor's draft, or on this one. */
  private freeCopy(typeId: number) {
    const current = this.selectedFloor()!.id;
    const others = this.floors()
      .filter((f) => f.id !== current)
      .flatMap((f) => [...f.equipment, ...(this.readDraft(f.id)?.equipment ?? [])]);
    const taken = new Set(
      [...others, ...this.canvasEquipment()]
        .filter((eq) => eq.typeId === typeId)
        .map((eq) => eq.copy),
    );
    let copy = 1;
    while (taken.has(copy)) copy++;
    return copy;
  }

  /**
   * The Type dropdown: the selected copy becomes a copy of another machine, numbered like a new one,
   * in the same spot and size, as one undo step. The database changes on Save, like any other change.
   */
  changeType(typeId: number) {
    const eq = this.selectedCopy();
    const type = this.unassignedEquipment().find((t) => t.id === typeId);
    if (!eq || !type || typeId === (eq.typeId ?? eq.id)) return;
    this.record();
    const copy = this.freeCopy(typeId);
    const id = -(typeId * 1000 + copy);
    this.canvasEquipment.update((list) =>
      list.map((e) =>
        e.id !== eq.id ? e : {
          ...e, id, typeId, copy, code: type.code, exercise: type.exercise, name: `${type.name} #${copy}`,
          floorX: null, floorY: null, isDirty: true, // a new copy: the old one goes on Save
        },
      ),
    );
    if (eq.floorX != null) this.removedUnsaved.set(true); // the old copy was saved, so the floor needs saving
    this.selectedId.set(id);
  }

  /**
   * Edit type: the selected copy's machine (name, code, status) in the Equipment page's form, saved at once.
   * Its copies on the map take the new name; the catalog reloads, so the floor's unsaved copies stay.
   */
  editType(eq: CanvasEquipment) {
    const type = this.unassignedEquipment().find((t) => t.id === (eq.typeId ?? eq.id));
    if (!type) return;
    const data: EquipmentFormData = {
      equipment: { name: type.name, code: type.code, status: type.status as EquipmentStatus },
    };
    this.dialog
      .open(EquipmentFormComponent, { data, width: '480px' })
      .afterClosed()
      .subscribe((form) => {
        if (!form) return;
        this.equipmentService
          .update(type.id, form)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: (saved) => {
              const rename = <T extends FloorPlanEquipment>(e: T): T =>
                e.typeId === saved.id ? { ...e, code: saved.code, name: `${saved.name} #${e.copy}` } : e;
              this.canvasEquipment.update((list) => list.map(rename));
              this.floors.update((floors) => floors.map((f) => ({ ...f, equipment: f.equipment.map(rename) })));
              this.snackBar.open(`${saved.name} saved`, undefined, { duration: 2000 });
              this.loadUnassigned();
            },
            // e.g. the machine was deleted meanwhile
            error: (err) =>
              this.snackBar.open(err.error?.message || 'Failed to save equipment', 'Dismiss', { duration: 3000 }),
          });
      });
  }

  /** Takes a copy off the floor; the database changes on Save. `record: false` when a drag already recorded it. */
  private removeCopy(eq: CanvasEquipment, record = true) {
    if (record) this.record();
    this.canvasEquipment.update((list) => list.filter((e) => e.id !== eq.id));
    if (this.selectedId() === eq.id) this.selectedId.set(null);
    if (eq.floorX != null) this.removedUnsaved.set(true); // it was saved (new copies have no floorX)
  }

  /**
   * The floor as it was before each change (add, move, duplicate, remove), newest last.
   * Cleared whenever a floor loads, which includes the reload after Save and discarding changes.
   */
  history = signal<{ equipment: CanvasEquipment[]; removed: boolean; selected: number | null }[]>([]);

  /** Remembers the floor before a change. Changes replace the list and its items, so no copying is needed. */
  private record() {
    const step = { equipment: this.canvasEquipment(), removed: this.removedUnsaved(), selected: this.selectedId() };
    this.history.update((h) => [...h.slice(-99), step]);
  }

  /** Puts the floor (and the selection) back as before the last change; undoing everything leaves nothing unsaved. */
  undo() {
    const h = this.history();
    const last = h[h.length - 1];
    if (!last) return;
    this.history.set(h.slice(0, -1));
    this.canvasEquipment.set(last.equipment);
    this.removedUnsaved.set(last.removed);
    this.selectedId.set(last.selected);
  }

  @HostListener('window:keydown', ['$event']) onKey(event: KeyboardEvent) {
    if (this.review || this.mode !== 'equipment' || this.dialog.openDialogs.length) return;
    if ((event.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable]')) return;
    if (event.key === 'Escape') {
      this.stamp.set(null);
      this.selectedId.set(null);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      return this.undo();
    }
    const eq = this.selectedCopy();
    if (!eq) return;
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      this.removeCopy(eq);
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd') {
      event.preventDefault(); // not the browser's bookmark shortcut
      this.addCopy(eq, eq.canvasX + eq.size * 0.75, eq.canvasY + eq.size * 0.75); // 30 px at the default size
    }
  }

  // --- Drag existing equipment on canvas ---

  startDragOnCanvas(event: MouseEvent, eq: CanvasEquipment) {
    event.preventDefault();
    event.stopPropagation(); // dragging a machine, not panning the map
    this.moved = false;
    this.selectedId.set(eq.id);
    if (event.ctrlKey || event.metaKey) return this.startResize(event, eq);
    this.activeDragEq = eq;

    const rect = this.canvasRef.nativeElement.getBoundingClientRect();
    const zoom = this.zoom();
    const v = this.view();
    this.dragOffsetX = (event.clientX - rect.left) / zoom + v.x - eq.canvasX;
    this.dragOffsetY = (event.clientY - rect.top) / zoom + v.y - eq.canvasY;

    const onMove = (e: MouseEvent) => {
      if (!this.activeDragEq) return;
      if (!this.moved) this.record(); // one undo step per drag
      this.moved = true;
      const newX = (e.clientX - rect.left) / zoom + v.x - this.dragOffsetX;
      const newY = (e.clientY - rect.top) / zoom + v.y - this.dragOffsetY;
      const half = eq.size / 2;
      const clampedX = Math.max(v.x + half, Math.min(newX, v.x + v.width - half));
      const clampedY = Math.max(v.y + half, Math.min(newY, v.y + v.height - half));

      this.canvasEquipment.update((list) =>
        list.map((item) =>
          item.id === this.activeDragEq!.id
            ? { ...item, canvasX: clampedX, canvasY: clampedY, isDirty: true }
            : item,
        ),
      );
    };

    const onUp = (e: MouseEvent) => {
      this.activeDragEq = null;
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      // Dropping a copy back on the catalog takes it off the floor
      const r = this.sidebarRef?.nativeElement.getBoundingClientRect();
      const moved = this.canvasEquipment().find((item) => item.id === eq.id);
      if (r && moved && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom)
        this.removeCopy(moved, false); // the drag's first move recorded where it was, so one undo puts it back
    };

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  /**
   * Ctrl-drag (⌘-drag on a Mac) resizes a copy instead of moving it. Its edge follows the pointer, so
   * dragging away from its centre grows it and dragging towards the centre shrinks it.
   */
  private startResize(event: MouseEvent, eq: CanvasEquipment) {
    const distance = (e: MouseEvent) => {
      const p = this.floorPoint(e);
      return Math.hypot(p.x - eq.canvasX, p.y - eq.canvasY);
    };
    const from = distance(event);
    const onMove = (e: MouseEvent) => {
      if (!this.moved) this.record(); // one undo step per resize
      this.moved = true;
      this.setSize(eq.id, eq.size + 2 * (distance(e) - from));
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  /** A copy's size as a percentage of the default (a pipe would add number formatting to the initial bundle). */
  percent(eq: CanvasEquipment) {
    return Math.round((eq.size * 100) / MARKER_SIZE);
  }

  /** The size buttons: the selected copy one step smaller or bigger, as one undo step. */
  resizeBy(step: number) {
    const eq = this.selectedCopy();
    if (!eq) return;
    this.record();
    this.setSize(eq.id, eq.size + step);
  }

  /** Sets a copy's marker width (MIN_SIZE to MAX_SIZE), moving it in if it would cross the edge of the view. */
  private setSize(id: number, size: number) {
    const s = Math.round(Math.min(MAX_SIZE, Math.max(MIN_SIZE, size)));
    this.canvasEquipment.update((list) =>
      list.map((e) =>
        e.id === id && e.size !== s ? { ...e, size: s, ...this.clampToView(e.canvasX, e.canvasY, s), isDirty: true } : e,
      ),
    );
  }

  removeFromFloor(eq: CanvasEquipment, event: Event) {
    event.stopPropagation();
    this.removeCopy(eq);
  }

  savePositions() {
    const floor = this.selectedFloor();
    if (!floor) return;

    this.saving.set(true);

    // The floor's whole list of copies (so removed ones go), each as its type + number
    const positions: EquipmentPosition[] = this.canvasEquipment().map((eq) => ({
      equipmentId: eq.typeId ?? eq.id,
      copy: eq.copy!,
      floorX: Math.round(eq.canvasX),
      floorY: Math.round(eq.canvasY),
      floorSize: eq.size,
    }));

    this.floorPlanService
      .updateEquipmentPositions(floor.id, positions)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.snackBar.open('Changes saved', 'Close', { duration: 2000 });
          // The database has the floor now: the draft goes, and the reload shows what was saved
          localStorage.removeItem(DRAFT_KEY + floor.id);
          this.removedUnsaved.set(false);
          this.canvasEquipment.update((list) =>
            list.map((eq) => ({ ...eq, isDirty: false })),
          );
          this.loadData();
        },
        error: (err) => {
          this.saving.set(false);
          // e.g. "Leg Curl #2 is already on Level 3"; the draft stays, so nothing is lost
          this.snackBar.open(err.error?.message || 'Failed to save positions', 'Close', {
            duration: 5000,
          });
        },
      });
  }
}
