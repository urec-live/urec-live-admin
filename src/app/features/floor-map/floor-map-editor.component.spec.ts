import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, Subject, throwError } from 'rxjs';
import { FloorLayoutEditorComponent } from './floor-layout-editor.component';
import { FloorMapEditorComponent } from './floor-map-editor.component';
import { FloorPlanService } from '../../core/services/floor-plan.service';
import { EquipmentService } from '../../core/services/equipment.service';
import { EquipmentFormComponent } from '../equipment/equipment-form/equipment-form.component';
import { FloorPlan, FloorPlanEquipment } from '../../core/models/floor-plan.model';

describe('Floor map editor', () => {
  const square = (x: number, y: number) =>
    [{ x, y }, { x: x + 200, y }, { x: x + 200, y: y + 200 }, { x, y: y + 200 }];
  // Like a seeded building floor: an outline over the whole floor (void, unlabelled) and a polygon room.
  const floor: FloorPlan = {
    id: 7, name: 'Level 1', width: 1000, height: 600, floorNumber: 1, imageUrl: null, equipment: [],
    layout: {
      version: 1,
      areas: [
        {
          id: 'l1-outline', name: 'Building outline', kind: 'void', shape: 'polygon',
          points: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 600 }, { x: 0, y: 600 }],
        },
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
  const undoButton = () => Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes('Undo'));
  // Drafts live in localStorage, which outlives each test
  const clearDrafts = () =>
    Object.keys(localStorage).filter((k) => k.startsWith('floorMap.draft.')).forEach((k) => localStorage.removeItem(k));
  let snackBar: jasmine.SpyObj<MatSnackBar>;
  let equipment: jasmine.SpyObj<EquipmentService>;

  afterEach(clearDrafts);
  beforeEach(async () => {
    clearDrafts();
    service = jasmine.createSpyObj<FloorPlanService>('FloorPlanService', [
      'getAll', 'getUnassignedEquipment', 'updateEquipmentPositions',
    ]);
    service.getAll.and.returnValue(of([floor]));
    service.getUnassignedEquipment.and.returnValue(of([rack]));
    service.updateEquipmentPositions.and.returnValue(of(floor));
    snackBar = jasmine.createSpyObj('MatSnackBar', ['open']);
    equipment = jasmine.createSpyObj<EquipmentService>('EquipmentService', ['create', 'update']);
    await TestBed.configureTestingModule({
      imports: [FloorMapEditorComponent],
      providers: [
        provideNoopAnimations(),
        { provide: FloorPlanService, useValue: service },
        { provide: EquipmentService, useValue: equipment },
      ],
    })
      // MatSnackBarModule provides its own MatSnackBar, so override it everywhere
      .overrideProvider(MatSnackBar, { useValue: snackBar })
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

  it('keeps a dropped copy unsaved until Save changes, then saves its spot', () => {
    expect(saveButton().disabled).toBeTrue();
    editor.zoom.set(0.5);
    editor.pan.set({ x: 30, y: 20 });
    fixture.detectChanges();

    // Screen pixels are halved at 50%, so this lands on floor pixel (480.4, 150.6).
    editor.onSidebarDragStart({ dataTransfer: null } as DragEvent, rack);
    const canvas = editor.canvasRef.nativeElement.getBoundingClientRect();
    editor.onCanvasDrop({
      preventDefault: () => {}, clientX: canvas.left + 240.2, clientY: canvas.top + 75.3,
    } as DragEvent);
    fixture.detectChanges();

    expect(editor.unassignedEquipment()).toEqual([rack]); // the catalog never runs out
    expect(el().textContent).toContain('Unsaved changes');
    expect(service.updateEquipmentPositions).not.toHaveBeenCalled();

    saveButton().click();
    fixture.detectChanges();

    expect(service.updateEquipmentPositions).toHaveBeenCalledOnceWith(7, [
      { equipmentId: 42, copy: 1, floorX: 480, floorY: 151, floorSize: 40 },
    ]);
    expect(editor.hasUnsavedChanges()).toBeFalse();
  });

  it('centres the machine icon in its circle, on the map and in the list', () => {
    editor.canvasEquipment.set([{ ...rack, floorPlanId: 7, canvasX: 100, canvasY: 100, size: 40, isDirty: false }]);
    fixture.detectChanges();
    const icons = [
      el().querySelector<HTMLElement>('.cursor-grab.select-none mat-icon')!,
      el().querySelector<HTMLElement>('[draggable="true"] mat-icon')!,
    ];
    for (const icon of icons) {
      const box = icon.getBoundingClientRect();
      const circle = icon.parentElement!.getBoundingClientRect();
      const glyph = parseFloat(getComputedStyle(icon).fontSize);
      expect([box.width, box.height]).toEqual([glyph, glyph]); // the glyph fills its box...
      expect(box.left + box.width / 2).toBeCloseTo(circle.left + circle.width / 2, 1); // ...and the box is centred
      expect(box.top + box.height / 2).toBeCloseTo(circle.top + circle.height / 2, 1);
    }
  });

  describe('Copies', () => {
    const copyOf = (type: FloorPlanEquipment, copy: number, floorPlanId: number, x: number, y: number): FloorPlanEquipment => ({
      ...type, id: -(type.id * 1000 + copy), typeId: type.id, copy, name: `${type.name} #${copy}`,
      status: 'No live status', floorPlanId, floorX: x, floorY: y,
    });
    const level2: FloorPlan = { ...floor, id: 8, name: 'Level 2', floorNumber: 2, equipment: [copyOf(rack, 1, 8, 500, 300)] };
    const names = () => editor.canvasEquipment().map((e) => e.name);
    const catalog = () => Array.from(el().querySelectorAll<HTMLElement>('[draggable="true"]'));
    const markers = () => Array.from(el().querySelectorAll<HTMLElement>('.cursor-grab.select-none'));
    const canvas = () => editor.canvasRef.nativeElement.getBoundingClientRect();
    // At 100% with no pan, floor pixel (x, y) is (x, y) from the canvas's corner.
    const drop = (x: number, y: number) => {
      editor.onSidebarDragStart({ dataTransfer: null } as DragEvent, rack);
      editor.onCanvasDrop({ preventDefault: () => {}, clientX: canvas().left + x, clientY: canvas().top + y } as DragEvent);
      fixture.detectChanges();
    };
    const clickFloor = (x: number, y: number) => {
      editor.canvasRef.nativeElement.dispatchEvent(
        new MouseEvent('click', { clientX: canvas().left + x, clientY: canvas().top + y, bubbles: true }));
      fixture.detectChanges();
    };
    const key = (k: string, init: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', { key: k, cancelable: true, bubbles: true, ...init });
      document.dispatchEvent(event);
      fixture.detectChanges();
      return event;
    };
    // Mouse down on a marker selects it; letting go at (x, y) on screen ends the drag there.
    const grab = (marker: HTMLElement, x = 0, y = 0) => {
      marker.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }));
      document.dispatchEvent(new MouseEvent('mouseup', { clientX: x, clientY: y }));
      fixture.detectChanges();
    };

    beforeEach(() => {
      service.getAll.and.returnValue(of([floor, level2]));
      editor.loadData();
      fixture.nativeElement.style.display = 'block';
      fixture.nativeElement.style.height = '700px';
      fixture.detectChanges();
    });

    it('adds numbered copies from a catalog that never runs out, and saves them as type + number', () => {
      expect(el().textContent).toContain('Equipment catalog');
      drop(100, 100);
      drop(200, 120);

      expect(names()).toEqual(['Squat Rack #2', 'Squat Rack #3']); // #1 is on Level 2
      expect(editor.canvasEquipment()[0]).toEqual(jasmine.objectContaining({
        id: -42002, typeId: 42, copy: 2, status: 'No live status', canvasX: 100, canvasY: 100, isDirty: true,
      }));
      expect(editor.unassignedEquipment()).toEqual([rack]);
      expect(catalog().length).toBe(1);

      saveButton().click();
      expect(service.updateEquipmentPositions).toHaveBeenCalledOnceWith(7, [
        { equipmentId: 42, copy: 2, floorX: 100, floorY: 100, floorSize: 40 },
        { equipmentId: 42, copy: 3, floorX: 200, floorY: 120, floorSize: 40 },
      ]);
    });

    it('stamps a copy on every click of the floor until Esc, and reuses a freed number', () => {
      catalog()[0].click();
      fixture.detectChanges();
      expect(el().querySelector('[data-testid="stamp-hint"]')!.textContent).toContain('Squat Rack');
      expect(catalog()[0].classList).toContain('bg-brand-100');

      clickFloor(300, 200);
      clickFloor(400, 200);
      expect(names()).toEqual(['Squat Rack #2', 'Squat Rack #3']);
      expect(editor.canvasEquipment()[1]).toEqual(jasmine.objectContaining({ canvasX: 400, canvasY: 200 }));

      key('Escape');
      expect(el().querySelector('[data-testid="stamp-hint"]')).toBeNull();
      clickFloor(500, 200);
      expect(names().length).toBe(2);

      grab(markers()[0]); // select #2 and remove it
      expect(key('Delete').defaultPrevented).toBeTrue();
      expect(names()).toEqual(['Squat Rack #3']);
      catalog()[0].click();
      clickFloor(500, 200);
      expect(names()).toEqual(['Squat Rack #3', 'Squat Rack #2']);
    });

    it('a moved pan does not stamp', () => {
      catalog()[0].click();
      const viewport = editor.viewportRef!.nativeElement;
      viewport.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: 10, clientY: 10 }));
      document.dispatchEvent(new MouseEvent('mousemove', { clientX: 60, clientY: 10 }));
      document.dispatchEvent(new MouseEvent('mouseup', { clientX: 60, clientY: 10 }));
      clickFloor(60, 10);
      expect(names()).toEqual([]);
    });

    it('duplicates with Ctrl+D, and removes with Delete, × or a drag back to the catalog, all saved on Save', () => {
      service.getAll.and.returnValue(of([{ ...floor, equipment: [copyOf(rack, 2, 7, 100, 100)] }, level2]));
      editor.loadData();
      fixture.detectChanges();
      expect(saveButton().disabled).toBeTrue();

      grab(markers()[0]);
      expect(el().querySelector('[data-testid="selected-copy"]')).not.toBeNull();
      expect(key('d', { ctrlKey: true }).defaultPrevented).toBeTrue();
      expect(names()).toEqual(['Squat Rack #2', 'Squat Rack #3']);
      expect(editor.canvasEquipment()[1]).toEqual(jasmine.objectContaining({ canvasX: 130, canvasY: 130, typeId: 42 }));

      key('Delete'); // the new copy was selected; removing it leaves nothing to save
      expect(names()).toEqual(['Squat Rack #2']);
      expect(editor.hasUnsavedChanges()).toBeFalse();

      grab(markers()[0]);
      key('d', { metaKey: true });
      fixture.detectChanges();
      markers()[1].querySelector<HTMLButtonElement>('button')!.click(); // × on #3
      expect(names()).toEqual(['Squat Rack #2']);

      const sidebar = editor.sidebarRef!.nativeElement.getBoundingClientRect();
      grab(markers()[0], sidebar.left + sidebar.width / 2, sidebar.top + sidebar.height / 2);
      fixture.detectChanges();
      expect(names()).toEqual([]);
      expect(editor.hasUnsavedChanges()).toBeTrue();

      saveButton().click();
      expect(service.updateEquipmentPositions).toHaveBeenCalledOnceWith(7, []);
    });

    it('leaves keys alone while typing in the search box', () => {
      drop(100, 100);
      const box = el().querySelector<HTMLInputElement>('input[aria-label="Search equipment"]')!;
      box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }));
      box.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
      expect(names()).toEqual(['Squat Rack #2']);
    });

    describe('type', () => {
      const bench: FloorPlanEquipment = { ...rack, id: 43, code: 'BP1', name: 'Flat Bench', exercise: 'Bench Press' };
      const typeSelect = () => el().querySelector<HTMLSelectElement>('[data-testid="copy-type"]')!;
      const shownType = () => typeSelect().selectedOptions[0]?.textContent?.trim();
      const pick = (name: string) => {
        const select = typeSelect();
        select.value = Array.from(select.options).find((o) => o.textContent?.trim() === name)!.value;
        select.dispatchEvent(new Event('change'));
        fixture.detectChanges();
      };
      const editTypeButton = () => el().querySelector<HTMLButtonElement>('[data-testid="edit-type"]')!;
      const form = { name: 'Power Rack', status: 'Available' as const }; // editing leaves the code out
      let open: jasmine.Spy;

      beforeEach(() => {
        // Saved here: Squat Rack #2, 60 wide. Level 2 has Squat Rack #1 and Flat Bench #1.
        const level2WithBench = { ...level2, equipment: [...level2.equipment, copyOf(bench, 1, 8, 600, 300)] };
        service.getAll.and.returnValue(
          of([{ ...floor, equipment: [{ ...copyOf(rack, 2, 7, 300, 300), floorSize: 60 }] }, level2WithBench]));
        service.getUnassignedEquipment.and.returnValue(of([rack, bench]));
        editor.loadData();
        fixture.detectChanges();
        open = spyOn((editor as any).dialog, 'open');
      });

      it('shows only for a selected copy, listing every machine with its own selected', async () => {
        expect(el().querySelector('[data-testid="copy-type"]')).toBeNull();
        grab(markers()[0]);
        await fixture.whenStable(); // ngModel writes the select's value after a tick
        expect(Array.from(typeSelect().options).map((o) => o.textContent?.trim())).toEqual(['Squat Rack', 'Flat Bench']);
        expect(shownType()).toBe('Squat Rack');
      });

      it('turns the copy into the next free copy of another machine, in place, as one undo step, saved on Save', async () => {
        grab(markers()[0]);
        await fixture.whenStable();
        pick('Flat Bench');

        expect(editor.canvasEquipment()).toEqual([jasmine.objectContaining({
          id: -43002, typeId: 43, copy: 2, name: 'Flat Bench #2', code: 'BP1', exercise: 'Bench Press',
          canvasX: 300, canvasY: 300, size: 60, isDirty: true,
        })]); // #1 is on Level 2
        expect(el().querySelector('[data-testid="copy-size"]')!.textContent).toContain('Flat Bench #2'); // still selected
        expect(editor.hasUnsavedChanges()).toBeTrue();
        expect(service.updateEquipmentPositions).not.toHaveBeenCalled();

        undoButton()!.click();
        fixture.detectChanges();
        expect(names()).toEqual(['Squat Rack #2']);
        expect(editor.hasUnsavedChanges()).toBeFalse();

        pick('Flat Bench');
        pick('Flat Bench'); // the same machine again changes nothing
        expect(names()).toEqual(['Flat Bench #2']);
        saveButton().click();
        expect(service.updateEquipmentPositions).toHaveBeenCalledOnceWith(7, [
          { equipmentId: 43, copy: 2, floorX: 300, floorY: 300, floorSize: 60 },
        ]); // Squat Rack #2 is gone
      });

      it("Edit type saves the machine at once and renames its copies on every floor, keeping unsaved changes", () => {
        drop(100, 100); // Squat Rack #3, unsaved
        grab(markers()[0]);
        open.and.returnValue({ afterClosed: () => of(form) });
        equipment.update.and.returnValue(of({ id: 42, code: 'SQ1', ...form } as any));
        service.getUnassignedEquipment.and.returnValue(of([{ ...rack, ...form }, bench]));
        const floorLoads = service.getAll.calls.count();

        editTypeButton().click();
        fixture.detectChanges();

        expect(open).toHaveBeenCalledWith(EquipmentFormComponent, jasmine.objectContaining({
          data: { equipment: { name: 'Squat Rack', code: 'SQ1', status: 'Available' } },
        }));
        expect(equipment.update).toHaveBeenCalledOnceWith(42, form);
        expect(names()).toEqual(['Power Rack #2', 'Power Rack #3']);
        expect(editor.floors()[1].equipment.map((e) => e.name)).toEqual(['Power Rack #1', 'Flat Bench #1']);
        expect(editor.unassignedEquipment().map((e) => e.name)).toEqual(['Power Rack', 'Flat Bench']);
        expect(snackBar.open).toHaveBeenCalledWith('Power Rack saved', undefined, { duration: 2000 });
        expect(service.getAll.calls.count()).toBe(floorLoads); // the floor didn't reload
        expect(editor.hasUnsavedChanges()).toBeTrue();
        expect(editor.canvasEquipment()[1].isDirty).toBeTrue();
      });

      it("Edit type changes nothing when cancelled, and shows the backend's reason when the save fails", () => {
        grab(markers()[0]);
        open.and.returnValue({ afterClosed: () => of(undefined) });
        editTypeButton().click();
        expect(equipment.update).not.toHaveBeenCalled();

        open.and.returnValue({ afterClosed: () => of(form) });
        equipment.update.and.returnValue(
          throwError(() => ({ error: { message: 'Equipment not found with id: 42' } })));
        editTypeButton().click();
        fixture.detectChanges();
        expect(snackBar.open).toHaveBeenCalledWith('Equipment not found with id: 42', 'Dismiss', { duration: 3000 });
        expect(names()).toEqual(['Squat Rack #2']);
      });
    });

    describe('size', () => {
      beforeEach(() => {
        service.getAll.and.returnValue(of([{ ...floor, equipment: [copyOf(rack, 2, 7, 100, 100)] }, level2]));
        editor.loadData();
        fixture.detectChanges();
      });
      const circle = (i = 0) => markers()[i].querySelector<HTMLElement>('.rounded-full')!;
      const sizeValue = () => el().querySelector('[data-testid="size-value"]')?.textContent?.trim();
      const sizeButton = (which: 'up' | 'down') => el().querySelector<HTMLButtonElement>(`[data-testid="size-${which}"]`)!;
      // Presses on the first copy with a modifier at floor pixel (fromX, 100), moves to each x, and lets go.
      const resize = (mod: MouseEventInit, fromX: number, ...toX: number[]) => {
        const at = (x: number) => ({ clientX: canvas().left + x, clientY: canvas().top + 100 });
        markers()[0].dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true, ...mod, ...at(fromX) }));
        for (const x of toX) document.dispatchEvent(new MouseEvent('mousemove', { ...mod, ...at(x) }));
        document.dispatchEvent(new MouseEvent('mouseup', at(toX[toX.length - 1] ?? fromX)));
        fixture.detectChanges();
      };

      it("grows the × slower than the copy, centred on the circle's top-right edge", () => {
        const measure = (size: number) => {
          editor.canvasEquipment.update((list) => list.map((e) => ({ ...e, size })));
          fixture.detectChanges();
          const c = circle().getBoundingClientRect();
          const x = markers()[0].querySelector<HTMLElement>('[data-testid="remove-copy"]')!.getBoundingClientRect();
          const zoom = c.width / size;
          return {
            width: Math.round(x.width / zoom),
            // where the ×'s centre is from the circle's centre, in floor pixels, right and up
            right: (x.left + x.width / 2 - (c.left + c.width / 2)) / zoom,
            up: (c.top + c.height / 2 - (x.top + x.height / 2)) / zoom,
          };
        };
        for (const [size, width] of [[20, 11], [40, 16], [160, 32]]) {
          const m = measure(size);
          expect(m.width).withContext(`× on a ${size} px copy`).toBe(width); // 16 px everywhere before
          expect(m.right).withContext(`right on ${size}`).toBeCloseTo((size / 2) * Math.SQRT1_2, 0);
          expect(m.up).withContext(`up on ${size}`).toBeCloseTo((size / 2) * Math.SQRT1_2, 0);
        }
      });

      it('Ctrl-drag resizes a copy without moving it, its edge following the pointer, as one undo step', () => {
        expect(circle().style.width).toBe('40px');
        resize({ ctrlKey: true }, 120, 140, 130); // grabbed at the edge (20 from the centre), let go 30 out
        const eq = editor.canvasEquipment()[0];
        expect([eq.size, eq.canvasX, eq.canvasY]).toEqual([60, 100, 100]);
        expect(circle().style.width).toBe('60px');
        expect(circle().style.height).toBe('60px');
        expect(markers()[0].style.left).toBe('70px'); // still centred on its spot
        expect(sizeValue()).toBe('150%');
        expect(editor.hasUnsavedChanges()).toBeTrue();

        key('z', { ctrlKey: true });
        expect(editor.canvasEquipment()[0].size).toBe(40);
        expect(editor.hasUnsavedChanges()).toBeFalse();

        resize({ metaKey: true }, 120, 100); // ⌘-drag too, here to the centre: as small as it goes
        expect(editor.canvasEquipment()[0].size).toBe(20);
        resize({ ctrlKey: true }, 110, 900);
        expect(editor.canvasEquipment()[0].size).toBe(160); // as big as it goes

        saveButton().click();
        expect(service.updateEquipmentPositions).toHaveBeenCalledOnceWith(7, [
          { equipmentId: 42, copy: 2, floorX: 100, floorY: 100, floorSize: 160 },
        ]);
      });

      it("a plain drag still moves it, and Ctrl-click doesn't open the Mac's right-click menu", () => {
        resize({}, 100, 150);
        expect(editor.canvasEquipment()[0]).toEqual(jasmine.objectContaining({ size: 40, canvasX: 150 }));
        const menu = (init: MouseEventInit) => {
          const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, ...init });
          markers()[0].dispatchEvent(event);
          return event.defaultPrevented;
        };
        expect(menu({ ctrlKey: true })).toBeTrue();
        expect(menu({})).toBeFalse();
      });

      it('the size buttons do it without dragging, from 50% to 400%, and move a copy in from the edge', () => {
        service.getAll.and.returnValue(of([{ ...floor, equipment: [copyOf(rack, 2, 7, 30, 300)] }, level2]));
        editor.loadData();
        fixture.detectChanges();
        expect(el().querySelector('[data-testid="copy-size"]')).toBeNull(); // nothing selected
        grab(markers()[0]);
        expect(el().querySelector('[data-testid="copy-size"]')!.textContent).toContain('Squat Rack #2');
        expect(sizeValue()).toBe('100%');

        sizeButton('up').click();
        fixture.detectChanges();
        expect(editor.canvasEquipment()[0].size).toBe(50);
        expect(sizeValue()).toBe('125%');
        undoButton()!.click();
        fixture.detectChanges();
        expect(editor.canvasEquipment()[0].size).toBe(40);

        sizeButton('down').click();
        sizeButton('down').click();
        fixture.detectChanges();
        expect(sizeValue()).toBe('50%');
        expect(sizeButton('down').disabled).toBeTrue();

        for (let i = 0; i < 14; i++) sizeButton('up').click();
        fixture.detectChanges();
        expect(sizeValue()).toBe('400%');
        expect(sizeButton('up').disabled).toBeTrue();
        // 160 wide at x 30 would cross the floor's left edge, so it moved in
        expect(editor.canvasEquipment()[0]).toEqual(jasmine.objectContaining({ canvasX: 80, canvasY: 300 }));
      });

      it('loads a saved size, keeps it on a Ctrl+D duplicate, and gives old drafts the default', () => {
        service.getAll.and.returnValue(of([{ ...floor, equipment: [{ ...copyOf(rack, 2, 7, 100, 100), floorSize: 80 }] }, level2]));
        editor.loadData();
        fixture.detectChanges();
        expect(circle().style.width).toBe('80px');
        grab(markers()[0]);
        key('d', { ctrlKey: true });
        expect(editor.canvasEquipment()[1]).toEqual(jasmine.objectContaining({ size: 80, canvasX: 160, canvasY: 160 }));
        saveButton().click();
        expect(service.updateEquipmentPositions).toHaveBeenCalledOnceWith(7, [
          { equipmentId: 42, copy: 2, floorX: 100, floorY: 100, floorSize: 80 },
          { equipmentId: 42, copy: 3, floorX: 160, floorY: 160, floorSize: 80 },
        ]);

        // A draft saved before copies had sizes
        const old = { ...copyOf(rack, 4, 7, 300, 300), canvasX: 300, canvasY: 300, isDirty: true };
        localStorage.setItem('floorMap.draft.7', JSON.stringify({ equipment: [old], removed: false }));
        editor.loadData();
        fixture.detectChanges();
        expect(editor.canvasEquipment()[0]).toEqual(jasmine.objectContaining({ name: 'Squat Rack #4', size: 40 }));
        expect(circle().style.width).toBe('40px');
      });
    });

    describe('undo', () => {
      beforeEach(() => {
        service.getAll.and.returnValue(of([{ ...floor, equipment: [copyOf(rack, 2, 7, 100, 100)] }, level2]));
        editor.loadData();
        fixture.detectChanges();
      });
      // Drags the first copy from screen x 0 to `to`, then lets go at (upX, upY).
      const drag = (to: number, upX = 0, upY = 0) => {
        markers()[0].dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true, clientX: 0, clientY: 0 }));
        document.dispatchEvent(new MouseEvent('mousemove', { clientX: to / 2, clientY: 0 }));
        document.dispatchEvent(new MouseEvent('mousemove', { clientX: to, clientY: 0 }));
        document.dispatchEvent(new MouseEvent('mouseup', { clientX: upX, clientY: upY }));
        fixture.detectChanges();
      };

      it('steps back through adds, moves and removals with the button, Ctrl+Z or ⌘Z', () => {
        expect(undoButton()!.disabled).toBeTrue();
        drop(300, 300);
        drag(50); // one step, however many mouse moves
        key('Delete'); // the dragged copy is selected
        expect(names()).toEqual(['Squat Rack #3']);
        expect(undoButton()!.disabled).toBeFalse();

        expect(key('z', { ctrlKey: true }).defaultPrevented).toBeTrue();
        expect(names()).toEqual(['Squat Rack #2', 'Squat Rack #3']);
        expect(editor.canvasEquipment()[0].canvasX).toBeCloseTo(150, 5);

        expect(key('z', { metaKey: true }).defaultPrevented).toBeTrue();
        expect(editor.canvasEquipment()[0].canvasX).toBe(100);

        undoButton()!.click();
        fixture.detectChanges();
        expect(names()).toEqual(['Squat Rack #2']);
        expect(editor.hasUnsavedChanges()).toBeFalse();
        expect(undoButton()!.disabled).toBeTrue();
        key('z', { ctrlKey: true }); // nothing left to undo
        expect(names()).toEqual(['Squat Rack #2']);
      });

      it('brings back a copy dragged onto the catalog in one step, and starts afresh after Save', () => {
        const sidebar = editor.sidebarRef!.nativeElement.getBoundingClientRect();
        drag(10, sidebar.left + sidebar.width / 2, sidebar.top + sidebar.height / 2);
        expect(names()).toEqual([]);
        key('z', { ctrlKey: true });
        expect(names()).toEqual(['Squat Rack #2']);
        expect(editor.canvasEquipment()[0].canvasX).toBe(100);
        expect(editor.hasUnsavedChanges()).toBeFalse();
        expect(el().querySelector('[data-testid="selected-copy"]')).not.toBeNull(); // selected again, as before the drag

        key('d', { ctrlKey: true });
        saveButton().click();
        fixture.detectChanges();
        expect(service.updateEquipmentPositions).toHaveBeenCalled();
        expect(undoButton()!.disabled).toBeTrue();
      });
    });

    describe('drafts', () => {
      const draftOf = (floorId: number) => JSON.parse(localStorage.getItem(`floorMap.draft.${floorId}`) ?? 'null');
      const draftNames = (floorId: number) => draftOf(floorId).equipment.map((e: FloorPlanEquipment) => e.name);
      const discardButton = () => Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Discard');

      it('keeps the floor in this browser from its first change, and Save publishes it and deletes the draft', () => {
        expect(draftOf(7)).toBeNull(); // opening a floor changes nothing
        drop(100, 100);
        expect(draftNames(7)).toEqual(['Squat Rack #2']);

        saveButton().click();
        fixture.detectChanges();
        expect(service.updateEquipmentPositions).toHaveBeenCalledOnceWith(7, [{ equipmentId: 42, copy: 2, floorX: 100, floorY: 100, floorSize: 40 }]);
        expect(draftOf(7)).toBeNull();
        expect(service.getAll).toHaveBeenCalledTimes(3); // the page load, this describe's reload, and the one after Save
      });

      it('resumes the draft after a reload, ready to save', () => {
        drop(100, 100);
        fixture.destroy();
        fixture = TestBed.createComponent(FloorMapEditorComponent);
        editor = fixture.componentInstance;
        fixture.detectChanges();

        expect(names()).toEqual(['Squat Rack #2']);
        expect(saveButton().disabled).toBeFalse();
        expect(snackBar.open).toHaveBeenCalledWith('Restored your unsaved changes on Level 1', 'Close', jasmine.anything());
      });

      it("keeps each floor's draft when switching floors, without asking, and numbers copies around them", () => {
        const open = spyOn((editor as any).dialog, 'open').and.callThrough();
        drop(100, 100); // #2: #1 is on Level 2
        editor.selectFloor(level2);
        fixture.detectChanges();
        expect(editor.selectedFloor()!.id).toBe(8);
        drop(200, 200); // #3: #2 is in Level 1's draft
        expect(names()).toEqual(['Squat Rack #1', 'Squat Rack #3']);
        expect(editor.canDeactivate()).toBeTrue(); // leaving the page keeps them too

        editor.selectFloor(floor);
        fixture.detectChanges();
        expect(names()).toEqual(['Squat Rack #2']);
        expect(draftNames(8)).toEqual(['Squat Rack #1', 'Squat Rack #3']);
        expect(open).not.toHaveBeenCalled();
      });

      it("Discard asks first, then deletes the draft and shows the database's copies", () => {
        service.getAll.and.returnValue(of([{ ...floor, equipment: [copyOf(rack, 2, 7, 100, 100)] }, level2]));
        editor.loadData();
        fixture.detectChanges();
        expect(discardButton()).toBeUndefined();
        grab(markers()[0]);
        key('Delete');
        expect(draftOf(7)).toEqual({ equipment: [], removed: true });

        const open = spyOn((editor as any).dialog, 'open').and.returnValue({ afterClosed: () => of(false) });
        discardButton()!.click();
        fixture.detectChanges();
        expect(names()).toEqual([]); // kept

        open.and.returnValue({ afterClosed: () => of(true) });
        discardButton()!.click();
        fixture.detectChanges();
        expect(names()).toEqual(['Squat Rack #2']);
        expect(editor.hasUnsavedChanges()).toBeFalse();
        expect(draftOf(7)).toBeNull();
        expect(discardButton()).toBeUndefined();
      });

      it('undoing back to what is saved deletes the draft', () => {
        drop(100, 100);
        key('z', { ctrlKey: true });
        expect(draftOf(7)).toBeNull();
      });

      it('a failed save says why and keeps the draft', () => {
        service.updateEquipmentPositions.and.returnValue(
          throwError(() => ({ error: { message: 'Squat Rack #2 is already on Level 2' } })));
        drop(100, 100);
        saveButton().click();
        fixture.detectChanges();
        expect(snackBar.open).toHaveBeenCalledWith('Squat Rack #2 is already on Level 2', 'Close', jasmine.anything());
        expect(draftNames(7)).toEqual(['Squat Rack #2']);
        expect(editor.hasUnsavedChanges()).toBeTrue();
      });
    });
  });

  describe('Add type', () => {
    const form = { name: 'Hip Thrust', code: 'HT1', status: 'Available' as const };
    const catalog = () =>
      Array.from(el().querySelectorAll('[draggable="true"] .truncate')).map((name) => name.textContent?.trim());
    const addType = () => (el().querySelector('[data-testid="add-type"]') as HTMLButtonElement).click();

    it('adds a machine from the Equipment form to the catalog, keeping the floor as it is', () => {
      const open = spyOn((editor as any).dialog, 'open').and.returnValue({ afterClosed: () => of(form) });
      equipment.create.and.returnValue(of({ id: 9, ...form } as any));
      service.getUnassignedEquipment.and.returnValue(of([rack, { ...rack, id: 9, code: 'HT1', name: 'Hip Thrust' }]));
      (editor as any).addCopy(rack, 100, 100); // an unsaved change, which must survive
      const floorLoads = service.getAll.calls.count();

      addType();
      fixture.detectChanges();

      expect(open).toHaveBeenCalledWith(EquipmentFormComponent, jasmine.objectContaining({ data: {} }));
      expect(equipment.create).toHaveBeenCalledWith(form);
      expect(catalog()).toEqual(['Squat Rack', 'Hip Thrust']);
      expect(snackBar.open).toHaveBeenCalledWith('Hip Thrust added to the catalog', undefined, { duration: 2000 });
      expect(service.getAll.calls.count()).toBe(floorLoads);
      expect(editor.canvasEquipment().map((e) => e.name)).toEqual(['Squat Rack #1']);
    });

    it('adds nothing when the form is cancelled, and says so when the save fails', () => {
      const open = spyOn((editor as any).dialog, 'open').and.returnValue({ afterClosed: () => of(undefined) });
      addType();
      expect(equipment.create).not.toHaveBeenCalled();

      open.and.returnValue({ afterClosed: () => of(form) });
      equipment.create.and.returnValue(throwError(() => new Error('409')));
      addType();
      fixture.detectChanges();
      expect(snackBar.open).toHaveBeenCalledWith('Failed to add equipment', 'Dismiss', { duration: 3000 });
      expect(catalog()).toEqual(['Squat Rack']);
    });
  });

  describe('zoom and pan', () => {
    const viewport = () => editor.viewportRef!.nativeElement;
    const at = (x: number, y: number) => {
      const r = viewport().getBoundingClientRect();
      return { clientX: r.left + x, clientY: r.top + y, bubbles: true };
    };
    // Where floor point (fx, fy) is drawn in the viewport.
    const screen = (fx: number, fy: number) => [
      editor.pan().x + fx * editor.zoom(), editor.pan().y + fy * editor.zoom(),
    ];
    beforeEach(() => {
      fixture.nativeElement.style.display = 'block';
      fixture.nativeElement.style.height = '700px';
      fixture.detectChanges();
    });

    it('fits the whole floor, centred, with no scroll bars', () => {
      editor.zoom.set(3);
      editor.fit();
      const { clientWidth: w, clientHeight: h } = viewport();
      expect(1000 * editor.zoom()).toBeLessThanOrEqual(w);
      expect(600 * editor.zoom()).toBeLessThanOrEqual(h);
      const [cx, cy] = screen(500, 300);
      expect(cx).toBeCloseTo(w / 2, 5);
      expect(cy).toBeCloseTo(h / 2, 5);
      expect(getComputedStyle(viewport()).overflow).toBe('hidden');
    });

    it('zooms with the wheel around the cursor, and a pinch zooms too', () => {
      editor.zoom.set(1);
      editor.pan.set({ x: 0, y: 0 });
      const wheel = new WheelEvent('wheel', { ...at(200, 100), deltaY: -100, cancelable: true });
      viewport().dispatchEvent(wheel);

      expect(wheel.defaultPrevented).toBeTrue(); // the page neither scrolls nor zooms
      expect(editor.zoom()).toBeGreaterThan(1);
      const [x, y] = screen(200, 100); // the floor point under the cursor stays under it
      expect(x).toBeCloseTo(200, 5);
      expect(y).toBeCloseTo(100, 5);

      const before = editor.zoom();
      viewport().dispatchEvent(new WheelEvent('wheel', { ...at(200, 100), deltaY: 20, ctrlKey: true, cancelable: true }));
      expect(editor.zoom()).toBeLessThan(before);
    });

    it('zooms with the + and − buttons, between Fit and 400%', () => {
      editor.fit();
      const fitted = editor.zoom();
      editor.zoom.set(1);
      const button = (label: string) => el().querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
      button('Zoom in').click();
      fixture.detectChanges();
      expect(editor.zoom()).toBeCloseTo(1.25, 5);
      expect(el().querySelector('[data-testid="zoom-level"]')!.textContent).toContain('125%');
      button('Zoom out').click();
      expect(editor.zoom()).toBeCloseTo(1, 5);
      for (let i = 0; i < 30; i++) button('Zoom in').click();
      expect(editor.zoom()).toBe(4);
      for (let i = 0; i < 60; i++) button('Zoom out').click();
      expect(editor.zoom()).toBeCloseTo(fitted, 5);
    });

    it('keeps the floor on screen however far it is zoomed or dragged', () => {
      editor.fit();
      const fitted = editor.zoom();
      const { clientWidth: w, clientHeight: h } = viewport();
      const wheel = (x: number, y: number, deltaY: number) => {
        for (let i = 0; i < 20; i++) viewport().dispatchEvent(new WheelEvent('wheel', { ...at(x, y), deltaY, cancelable: true }));
      };
      const drag = (dx: number, dy: number) => {
        viewport().dispatchEvent(new MouseEvent('mousedown', { ...at(w / 2, h / 2), button: 0 }));
        document.dispatchEvent(new MouseEvent('mousemove', at(w / 2 + dx, h / 2 + dy)));
        document.dispatchEvent(new MouseEvent('mouseup', at(w / 2 + dx, h / 2 + dy)));
      };
      const coversViewport = () => {
        const [left, top] = screen(0, 0);
        const [right, bottom] = screen(1000, 600);
        expect(left).toBeLessThanOrEqual(0.001);
        expect(top).toBeLessThanOrEqual(0.001);
        expect(right).toBeGreaterThanOrEqual(w - 0.001);
        expect(bottom).toBeGreaterThanOrEqual(h - 0.001);
      };

      // Zooming in over the grey corner used to push the floor off screen.
      wheel(2, 2, -300);
      expect(editor.zoom()).toBe(4);
      coversViewport();
      drag(5000, 5000);
      coversViewport();
      drag(-9000, -9000);
      coversViewport();

      // Zooming out stops at Fit, with the whole floor inside the viewport.
      wheel(w - 2, h - 2, 300);
      expect(editor.zoom()).toBeCloseTo(fitted, 5);
      drag(-5000, 5000);
      const [left, top] = screen(0, 0);
      const [right, bottom] = screen(1000, 600);
      expect(left).toBeGreaterThanOrEqual(-0.001);
      expect(top).toBeGreaterThanOrEqual(-0.001);
      expect(right).toBeLessThanOrEqual(w + 0.001);
      expect(bottom).toBeLessThanOrEqual(h + 0.001);
    });

    it('shows only the building when it fills part of the floor (Level 5), and saves spots in floor pixels', () => {
      const level5: FloorPlan = {
        ...floor, id: 9, name: 'Level 5', floorNumber: 5,
        layout: {
          version: 1,
          areas: [{
            id: 'l5-outline', name: 'Level 5', kind: 'void', shape: 'polygon',
            points: [{ x: 600, y: 100 }, { x: 900, y: 100 }, { x: 900, y: 500 }, { x: 600, y: 500 }],
          }],
        },
        equipment: [{ ...rack, id: -43001, typeId: 43, copy: 1, code: 'TM1', name: 'Treadmill #1', floorPlanId: 9, floorX: 700, floorY: 200 }],
      };
      editor.selectFloor(level5);
      fixture.detectChanges();
      editor.fit();
      fixture.detectChanges();

      // The building (600..900 × 100..500) with a 40 px margin, drawn in floor pixels.
      expect(editor.view()).toEqual({ x: 560, y: 60, width: 380, height: 480 });
      const canvas = editor.canvasRef.nativeElement;
      expect(canvas.style.width).toBe('380px');
      expect(canvas.querySelector('svg')!.getAttribute('viewBox')).toBe('560 60 380 480');
      const marker = el().querySelector<HTMLElement>('.cursor-grab.select-none')!;
      expect(marker.style.left).toBe(`${700 - 560 - 20}px`);

      // Fit centres the building.
      const { clientWidth: w, clientHeight: h } = viewport();
      expect(editor.pan().x + (750 - 560) * editor.zoom()).toBeCloseTo(w / 2, 5);
      expect(editor.pan().y + (300 - 60) * editor.zoom()).toBeCloseTo(h / 2, 5);

      // A drop 50 floor px in from the canvas's corner lands at floor pixel (610, 110), and is saved there.
      editor.onSidebarDragStart({ dataTransfer: null } as DragEvent, rack);
      const corner = canvas.getBoundingClientRect();
      editor.onCanvasDrop({
        preventDefault: () => {}, clientX: corner.left + 50 * editor.zoom(), clientY: corner.top + 50 * editor.zoom(),
      } as DragEvent);
      editor.savePositions();
      expect(service.updateEquipmentPositions).toHaveBeenCalledOnceWith(9, [
        { equipmentId: 43, copy: 1, floorX: 700, floorY: 200, floorSize: 40 },
        { equipmentId: 42, copy: 1, floorX: 610, floorY: 110, floorSize: 40 },
      ]);
    });

    it('pans when the background is dragged, but drags a machine when a machine is', () => {
      editor.zoom.set(2);
      editor.pan.set({ x: -300, y: -300 });
      viewport().dispatchEvent(new MouseEvent('mousedown', { ...at(50, 50), button: 0 }));
      document.dispatchEvent(new MouseEvent('mousemove', at(110, 90)));
      document.dispatchEvent(new MouseEvent('mouseup', at(110, 90)));
      expect(editor.pan()).toEqual({ x: -240, y: -260 });

      // A placed machine: dragging it 60 screen px at 200% moves it 30 floor px, and the map stays put.
      editor.canvasEquipment.set([{ ...rack, floorPlanId: 7, canvasX: 100, canvasY: 100, size: 40, isDirty: false }]);
      fixture.detectChanges();
      const marker = el().querySelector<HTMLElement>('.cursor-grab.select-none')!;
      const [mx, my] = screen(100, 100);
      marker.dispatchEvent(new MouseEvent('mousedown', { ...at(mx, my), button: 0 }));
      document.dispatchEvent(new MouseEvent('mousemove', at(mx + 60, my)));
      document.dispatchEvent(new MouseEvent('mouseup', at(mx + 60, my)));
      expect(editor.pan()).toEqual({ x: -240, y: -260 });
      expect(editor.canvasEquipment()[0].canvasX).toBeCloseTo(130, 5);
      expect(editor.canvasEquipment()[0].isDirty).toBeTrue();
    });
  });

  describe('zoom on Rooms & places', () => {
    const button = (label: string) => el().querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
    const level = () => el().querySelector('[data-testid="zoom-level"]')!.textContent!.trim();
    const tab = (name: string) => {
      Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.trim() === name)!.click();
      fixture.detectChanges();
    };
    const nextFrame = async () => {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      fixture.detectChanges();
    };
    const rooms = () =>
      fixture.debugElement.query((d) => d.componentInstance instanceof FloorLayoutEditorComponent)
        .componentInstance as FloorLayoutEditorComponent;
    beforeEach(async () => {
      fixture.nativeElement.style.display = 'block';
      fixture.nativeElement.style.height = '700px';
      fixture.detectChanges();
      await nextFrame();
    });

    it('opens fitted, and the toolbar zooms the tab that is open', async () => {
      const equipmentZoom = editor.zoom();
      tab('Rooms & places');
      await nextFrame();
      const fitted = rooms().zoom();
      const { clientWidth: w, clientHeight: h } = rooms().viewportRef!.nativeElement;
      expect(fitted).toBeCloseTo(Math.min(w / 1000, h / 600) * 0.95, 5);
      expect(level()).toBe(`${Math.round(fitted * 100)}%`);

      button('Zoom in').click();
      fixture.detectChanges();
      expect(rooms().zoom()).toBeCloseTo(fitted * 1.25, 5);
      expect(level()).toBe(`${Math.round(fitted * 125)}%`);
      for (let i = 0; i < 30; i++) button('Zoom in').click();
      expect(rooms().zoom()).toBe(4);
      button('Zoom out').click();
      expect(rooms().zoom()).toBeCloseTo(3.2, 5);
      button('Fit the floor').click();
      expect(rooms().zoom()).toBeCloseTo(fitted, 5);
      expect(editor.zoom()).toBe(equipmentZoom);

      tab('Equipment positions');
      await nextFrame();
      button('Zoom in').click();
      fixture.detectChanges();
      expect(editor.zoom()).toBeCloseTo(equipmentZoom * 1.25, 5);
      expect(level()).toBe(`${Math.round(equipmentZoom * 125)}%`);
    });

    it('fits each floor as it is opened, and does nothing for a tab closed before its first fit', async () => {
      tab('Rooms & places');
      tab('Equipment positions');
      await nextFrame();
      tab('Rooms & places');
      await nextFrame();
      const fitted = rooms().zoom();
      button('Zoom in').click();
      editor.selectFloor({ ...floor, id: 8, width: 2000, height: 1200, layout: null });
      fixture.detectChanges();
      await nextFrame();
      expect(rooms().zoom()).toBeCloseTo(fitted / 2, 5);
    });
  });

  describe('while the backend answers', () => {
    const nextFrame = async () => {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      fixture.detectChanges();
    };
    const covered = () => !!el().querySelector('[data-testid="reloading"]');
    const rooms = () =>
      fixture.debugElement.query((d) => d.componentInstance instanceof FloorLayoutEditorComponent)
        ?.componentInstance as FloorLayoutEditorComponent | undefined;
    const click = (name: string) => {
      Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes(name))!.click();
      fixture.detectChanges();
    };
    let floors: Subject<FloorPlan[]>;
    let catalog: Subject<FloorPlanEquipment[]>;
    /** From here on, the floors and the catalog answer when the test says so, as over a network. */
    const answerLater = () => {
      floors = new Subject();
      catalog = new Subject();
      service.getAll.and.returnValue(floors);
      service.getUnassignedEquipment.and.returnValue(catalog);
    };
    const size = () => {
      fixture.nativeElement.style.display = 'block';
      fixture.nativeElement.style.height = '700px';
      fixture.detectChanges();
    };

    it('opens the first floor fitted, although the catalog is still loading', async () => {
      fixture.destroy();
      answerLater();
      fixture = TestBed.createComponent(FloorMapEditorComponent);
      editor = fixture.componentInstance;
      size();
      expect(el().querySelector('mat-spinner')).not.toBeNull();
      expect(editor.viewportRef).toBeUndefined();

      await nextFrame();
      floors.next([floor]);
      fixture.detectChanges();
      await nextFrame();
      const { clientWidth: w, clientHeight: h } = editor.viewportRef!.nativeElement;
      const fitted = Math.min(w / 1000, h / 600) * 0.95;
      expect(editor.zoom()).toBeCloseTo(fitted, 5);
      expect(editor.pan().x).toBeCloseTo((w - 1000 * fitted) / 2, 5);
      expect(covered()).toBeTrue(); // no clicks until the catalog is there too

      catalog.next([rack]);
      fixture.detectChanges();
      expect(covered()).toBeFalse();
      expect(editor.zoom()).toBeCloseTo(fitted, 5);
      expect(el().querySelector('[data-testid="zoom-level"]')!.textContent).toBe(`${Math.round(fitted * 100)}%`);
    });

    it("saving machines keeps the other tab's unsaved room edits, zoom and selection", async () => {
      size();
      editor.onSidebarDragStart({ dataTransfer: null } as DragEvent, rack);
      const corner = editor.canvasRef.nativeElement.getBoundingClientRect();
      editor.onCanvasDrop({ preventDefault: () => {}, clientX: corner.left + 50, clientY: corner.top + 50 } as DragEvent);
      fixture.detectChanges();
      click('Rooms & places');
      await nextFrame();
      const tab = rooms()!;
      const fitness = tab.draft.areas[1];
      tab.selectedId = fitness.id;
      tab.field(fitness, 'name', 'Weights');
      tab.zoomButton(2);
      const zoom = tab.zoom();
      fixture.detectChanges();

      answerLater();
      click('Save changes');
      expect(service.updateEquipmentPositions).toHaveBeenCalledTimes(1);
      expect(covered()).toBeTrue();
      floors.next([structuredClone(floor)]);
      fixture.detectChanges();
      catalog.next([rack]);
      fixture.detectChanges();
      await nextFrame();

      expect(covered()).toBeFalse();
      expect(rooms()).toBe(tab);
      expect(tab.draft.areas[1].name).toBe('Weights');
      expect([tab.dirty, tab.selectedId, tab.zoom()]).toEqual([true, fitness.id, zoom]);
      expect(editor.hasUnsavedChanges()).toBeFalse(); // the machines did save
      expect(editor.layoutDirty()).toBeTrue(); // so leaving still asks
      const open = spyOn((editor as any).dialog, 'open').and.returnValue({ afterClosed: () => of(false) });
      editor.selectFloor({ ...floor, id: 8 });
      expect(open).toHaveBeenCalledTimes(1);
      expect(editor.selectedFloor()!.id).toBe(7);
    });

    it('still asks before leaving unsaved room edits after a click on the floor already open', async () => {
      size();
      click('Rooms & places');
      await nextFrame();
      rooms()!.field(rooms()!.draft.areas[1], 'name', 'Weights');
      editor.selectFloor(editor.floors()[0]);
      fixture.detectChanges();
      expect(editor.layoutDirty()).toBeTrue();
      expect(rooms()!.draft.areas[1].name).toBe('Weights');

      // Confirming the switch drops them, and the question with them
      spyOn((editor as any).dialog, 'open').and.returnValue({ afterClosed: () => of(true) });
      editor.selectFloor({ ...floor, id: 8 });
      expect(editor.layoutDirty()).toBeFalse();
      fixture.detectChanges();
      expect(rooms()!.draft.areas[1].name).toBe('Fitness');
    });

    it('uncovers the editor when a reload fails, with everything still there', () => {
      size();
      answerLater();
      editor.loadData();
      fixture.detectChanges();
      expect(covered()).toBeTrue();
      floors.error(new Error('offline'));
      fixture.detectChanges();
      expect(covered()).toBeFalse();
      expect(editor.selectedFloor()!.id).toBe(7);
      expect(snackBar.open).toHaveBeenCalledWith('Failed to load floor plans', 'Close', { duration: 3000 });
    });
  });

  describe('search', () => {
    const placed = (id: number, code: string, name: string, floorPlanId: number, x: number, y: number): FloorPlanEquipment => ({
      ...rack, id, code, name, floorPlanId, floorX: x, floorY: y,
    });
    const bench = placed(50, 'BP1', 'Bench Press', 7, 600, 300);
    const rower = placed(60, 'RW1', 'Rower', 8, 500, 300);
    const level2: FloorPlan = { ...floor, id: 8, name: 'Level 2', floorNumber: 2, equipment: [rower] };
    const viewport = () => editor.viewportRef!.nativeElement;
    const box = () => el().querySelector<HTMLInputElement>('input[aria-label="Search equipment"]')!;
    const type = (text: string) => {
      box().value = text;
      box().dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const results = () =>
      Array.from(el().querySelectorAll<HTMLButtonElement>('[data-testid="search-result"]'));
    const unassigned = () =>
      Array.from(el().querySelectorAll('[draggable="true"] .truncate')).map((name) => name.textContent?.trim());
    // Floor point (fx, fy) is drawn at the middle of the viewport, close up, with its name showing.
    const expectFocusedOn = (fx: number, fy: number, name: string) => {
      fixture.detectChanges();
      expect(editor.zoom()).toBeGreaterThanOrEqual(1.5);
      expect(editor.pan().x + fx * editor.zoom()).toBeCloseTo(viewport().clientWidth / 2, 5);
      expect(editor.pan().y + fy * editor.zoom()).toBeCloseTo(viewport().clientHeight / 2, 5);
      expect(el().querySelector('[data-testid="found-equipment"]')!.textContent).toContain(name);
    };
    const nextFrame = () => new Promise((done) => requestAnimationFrame(done));

    beforeEach(async () => {
      service.getAll.and.returnValue(of([{ ...floor, equipment: [bench] }, level2]));
      editor.loadData();
      fixture.nativeElement.style.display = 'block';
      fixture.nativeElement.style.height = '700px';
      fixture.detectChanges();
      await nextFrame(); // the first floor's fit
      editor.fit();
    });

    it('filters the catalog by name or code, and lists matches already on a floor', () => {
      expect(unassigned()).toEqual(['Squat Rack']);
      expect(results()).toEqual([]);

      type('row');
      expect(results().map((b) => b.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['place Rower RW1 · Level 2']);
      expect(unassigned()).toEqual([]);
      expect(el().textContent).toContain('No equipment matches');

      type('sq1');
      expect(results()).toEqual([]);
      expect(el().textContent).toContain('None placed yet');
      expect(unassigned()).toEqual(['Squat Rack']);
    });

    it('shows a machine on this floor close up when its result is clicked', () => {
      type('bench');
      results()[0].click();
      expectFocusedOn(600, 300, 'Bench Press');

      type('');
      expect(el().querySelector('[data-testid="found-equipment"]')).toBeNull();
    });

    it('switches to the floor of the first match on Enter, then shows the machine close up', async () => {
      type('rw1');
      box().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      fixture.detectChanges();
      expect(editor.selectedFloor()!.id).toBe(8);

      await nextFrame(); // the new floor's fit, then the close-up
      expectFocusedOn(500, 300, 'Rower');
    });
  });
});
