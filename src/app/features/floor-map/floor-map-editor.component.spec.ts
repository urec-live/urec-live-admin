import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';
import { FloorMapEditorComponent } from './floor-map-editor.component';
import { FloorPlanService } from '../../core/services/floor-plan.service';
import { FloorPlan, FloorPlanEquipment } from '../../core/models/floor-plan.model';

describe('Floor map editor', () => {
  const square = (x: number, y: number) =>
    [{ x, y }, { x: x + 200, y }, { x: x + 200, y: y + 200 }, { x, y: y + 200 }];
  // Like a seeded building floor: an unnamed-looking outline (void) and a polygon room.
  const floor: FloorPlan = {
    id: 7, name: 'Level 1', width: 1000, height: 600, floorNumber: 1, imageUrl: null, equipment: [],
    layout: {
      version: 1,
      areas: [
        { id: 'l1-outline', name: 'Building outline', kind: 'void', shape: 'polygon', points: square(0, 0) },
        { id: 'l1-fitness', name: 'Fitness', kind: 'strength', shape: 'polygon', points: square(400, 100) },
      ],
    },
  };
  const rack: FloorPlanEquipment = {
    id: 42, code: 'SQ1', name: 'Squat Rack', status: 'Available', exercise: 'Squat',
    floorX: null, floorY: null, floorLabel: null, floorPlanId: null,
  };
  let fixture: ComponentFixture<FloorMapEditorComponent>;
  let editor: FloorMapEditorComponent;
  let service: jasmine.SpyObj<FloorPlanService>;
  const el = (): HTMLElement => fixture.nativeElement;
  const saveButton = () =>
    Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes('Save changes'))!;

  beforeEach(async () => {
    service = jasmine.createSpyObj<FloorPlanService>('FloorPlanService', [
      'getAll', 'getUnassignedEquipment', 'updateEquipmentPositions',
    ]);
    service.getAll.and.returnValue(of([floor]));
    service.getUnassignedEquipment.and.returnValue(of([rack]));
    service.updateEquipmentPositions.and.returnValue(of(floor));
    await TestBed.configureTestingModule({
      imports: [FloorMapEditorComponent],
      providers: [provideNoopAnimations(), { provide: FloorPlanService, useValue: service }],
    })
      // MatSnackBarModule provides its own MatSnackBar, so override it everywhere
      .overrideProvider(MatSnackBar, { useValue: jasmine.createSpyObj('MatSnackBar', ['open']) })
      .compileComponents();
    fixture = TestBed.createComponent(FloorMapEditorComponent);
    editor = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('names the rooms on the map but not the outline', () => {
    const labels = Array.from(el().querySelectorAll('svg text')).map((t) => t.textContent?.trim());
    expect(labels).toEqual(['Fitness']);
    const fitness = el().querySelector('svg text')!;
    expect(fitness.getAttribute('x')).toBe('500');
    expect(fitness.getAttribute('y')).toBe('200');
  });

  it('keeps a dropped machine unsaved until Save changes, then saves its spot', () => {
    expect(saveButton().disabled).toBeTrue();

    editor.onSidebarDragStart({ dataTransfer: null } as DragEvent, rack);
    const canvas = editor.canvasRef.nativeElement.getBoundingClientRect();
    editor.onCanvasDrop({
      preventDefault: () => {}, clientX: canvas.left + 480.4, clientY: canvas.top + 150.6,
    } as DragEvent);
    fixture.detectChanges();

    expect(editor.unassignedEquipment()).toEqual([]);
    expect(el().textContent).toContain('Unsaved changes');
    expect(service.updateEquipmentPositions).not.toHaveBeenCalled();

    saveButton().click();
    fixture.detectChanges();

    expect(service.updateEquipmentPositions).toHaveBeenCalledOnceWith(7, [
      { equipmentId: 42, floorX: 480, floorY: 151, floorLabel: undefined },
    ]);
    expect(editor.hasUnsavedChanges()).toBeFalse();
  });
});
