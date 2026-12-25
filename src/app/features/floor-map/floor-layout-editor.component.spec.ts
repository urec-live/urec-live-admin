import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { FloorLayoutEditorComponent } from './floor-layout-editor.component';
import { FloorPlanService } from '../../core/services/floor-plan.service';
import { FloorArea, FloorPlan } from '../../core/models/floor-plan.model';
describe('Floor layout editor', () => {
  const floor: FloorPlan = {
    id: 7,
    name: 'Ground',
    width: 800,
    height: 600,
    floorNumber: 0,
    imageUrl: null,
    equipment: [],
    layout: {
      version: 1,
      areas: [
        {
          id: 'pool',
          name: 'Pool',
          kind: 'pool',
          shape: 'rect',
          x: 20,
          y: 40,
          width: 200,
          height: 150,
        },
      ],
    },
  };
  let service: jasmine.SpyObj<FloorPlanService>,
    fixture: ComponentFixture<FloorLayoutEditorComponent>,
    editor: FloorLayoutEditorComponent;
  beforeEach(async () => {
    service = jasmine.createSpyObj('FloorPlanService', ['updateLayout']);
    await TestBed.configureTestingModule({
      imports: [FloorLayoutEditorComponent],
      providers: [{ provide: FloorPlanService, useValue: service }],
    }).compileComponents();
    fixture = TestBed.createComponent(FloorLayoutEditorComponent);
    fixture.componentRef.setInput('floor', structuredClone(floor));
    fixture.detectChanges();
    editor = fixture.componentInstance;
  });
  it('keeps edits local until save and emits the persisted floor', () => {
    const dirty = spyOn(editor.dirtyChange, 'emit'),
      saved = spyOn(editor.saved, 'emit');
    editor.field(editor.draft.areas[0], 'name', 'Aquatics');
    expect(floor.layout!.areas[0].name).toBe('Pool');
    expect(dirty).toHaveBeenCalledWith(true);
    const updated = { ...floor, layout: structuredClone(editor.draft) };
    service.updateLayout.and.returnValue(of(updated));
    editor.save();
    expect(service.updateLayout).toHaveBeenCalledWith(7, editor.draft);
    expect(saved).toHaveBeenCalledWith(updated);
    expect(editor.dirty).toBeFalse();
  });
  it('preserves unsaved geometry after a rejected save', () => {
    editor.field(editor.draft.areas[0], 'width', 9999);
    service.updateLayout.and.returnValue(
      throwError(() => ({ error: { detail: 'Outside floor' } })),
    );
    editor.save();
    expect(editor.dirty).toBeTrue();
    expect(editor.error).toBe('Outside floor');
    expect(editor.draft.areas[0].width).toBe(9999);
  });
  it('creates and edits polygon vertices and deletes draft areas', () => {
    editor.add('polygon');
    const p = editor.selected!;
    expect(p.points!.length).toBe(3);
    editor.vertex(p, 0, 'x', 80);
    editor.addVertex(p);
    expect(p.points!.length).toBe(4);
    expect(p.points![0].x).toBe(80);
    editor.removeVertex(p);
    expect(p.points!.length).toBe(3);
    editor.remove(p);
    expect(editor.draft.areas.length).toBe(1);
    expect(editor.dirty).toBeTrue();
  });
  it('clamps drag and resize to floor bounds', () => {
    const a = editor.draft.areas[0];
    editor.selectedId = a.id;
    editor.drag(new MouseEvent('mousedown', { clientX: 20, clientY: 40 }), a);
    document.dispatchEvent(
      new MouseEvent('mousemove', { clientX: 1000, clientY: 1000 }),
    );
    document.dispatchEvent(new MouseEvent('mouseup'));
    expect(a.x).toBe(600);
    expect(a.y).toBe(450);
    editor.drag(
      new MouseEvent('mousedown', { clientX: 800, clientY: 600 }),
      a,
      'resize',
    );
    document.dispatchEvent(
      new MouseEvent('mousemove', { clientX: 1500, clientY: 1500 }),
    );
    document.dispatchEvent(new MouseEvent('mouseup'));
    expect(a.width).toBe(200);
    expect(a.height).toBe(150);
  });

  describe('zoom and pan', () => {
    const polygon = (id: string, kind: string, x: number, y: number, right: number, bottom: number) =>
      ({
        id, name: id, kind, shape: 'polygon',
        points: [{ x, y }, { x: right, y }, { x: right, y: bottom }, { x, y: bottom }],
      }) as FloorArea;
    // Like the seeded Level 5: the building fills only the east of its floor, and its outline and Fitness cover it.
    const level5: FloorPlan = {
      ...floor, id: 9, name: 'Level 5', width: 2680, height: 900,
      layout: {
        version: 1,
        areas: [
          polygon('outline', 'void', 1628, 4, 2678, 898),
          polygon('fitness', 'strength', 1744, 192, 2548, 654),
          { id: 'office', name: 'Office', kind: 'room', shape: 'rect', x: 1900, y: 300, width: 200, height: 100 },
        ],
      },
    };
    const el = (): HTMLElement => fixture.nativeElement;
    const viewport = () => editor.viewportRef!.nativeElement;
    const area = (id: string) => editor.draft.areas.find((a) => a.id === id)!;
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    /** Where floor pixel (x, y) is on screen, measured from the drawing itself. */
    const screen = (x: number, y: number) => {
      const svg = el().querySelector('svg')!;
      const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM()!);
      return { clientX: p.x, clientY: p.y };
    };
    /** Real events on whatever is drawn at the point, as a mouse would send them. */
    const press = (at: { clientX: number; clientY: number }, init: MouseEventInit = {}) => {
      const target = document.elementFromPoint(at.clientX, at.clientY)!;
      target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, ...at, ...init }));
      return target;
    };
    const moveTo = (at: { clientX: number; clientY: number }) => {
      document.dispatchEvent(new MouseEvent('mousemove', at));
      fixture.detectChanges();
    };
    const release = (from: Element, at: { clientX: number; clientY: number }) => {
      document.dispatchEvent(new MouseEvent('mouseup', at));
      // Browsers send the click to what the press and the release share
      const to = document.elementFromPoint(at.clientX, at.clientY);
      if (to === from) to.dispatchEvent(new MouseEvent('click', { bubbles: true, ...at }));
      fixture.detectChanges();
    };
    const drag = (at: { clientX: number; clientY: number }, dx: number, dy: number, init: MouseEventInit = {}) => {
      const to = { clientX: at.clientX + dx, clientY: at.clientY + dy };
      const from = press(at, init);
      moveTo(to);
      release(from, to);
    };
    const click = (at: { clientX: number; clientY: number }) => release(press(at), at);
    const wheel = (at: { clientX: number; clientY: number }, deltaY: number, init: WheelEventInit = {}) => {
      const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY, ...at, ...init });
      document.elementFromPoint(at.clientX, at.clientY)!.dispatchEvent(event);
      fixture.detectChanges();
      return event;
    };
    const near = (a: { clientX: number; clientY: number }, b: { clientX: number; clientY: number }, by = 0.5) => {
      expect(Math.abs(a.clientX - b.clientX)).withContext('x').toBeLessThan(by);
      expect(Math.abs(a.clientY - b.clientY)).withContext('y').toBeLessThan(by);
    };

    beforeEach(async () => {
      // On top of Jasmine's own report, so elementFromPoint finds the editor
      el().setAttribute('style', 'position: fixed; left: 0; top: 0; z-index: 9999; width: 900px; height: 400px');
      fixture.componentRef.setInput('floor', structuredClone(level5));
      fixture.detectChanges();
      await nextFrame();
      fixture.detectChanges();
    });

    it('opens with the building fitted and centred, and no scroll bars', () => {
      const box = viewport().getBoundingClientRect();
      const topLeft = screen(1628, 4);
      const bottomRight = screen(2678, 898);
      expect(topLeft.clientX).toBeGreaterThanOrEqual(box.left);
      expect(topLeft.clientY).toBeGreaterThanOrEqual(box.top);
      expect(bottomRight.clientX).toBeLessThanOrEqual(box.right + 1);
      expect(bottomRight.clientY).toBeLessThanOrEqual(box.bottom + 1);
      // It fills the viewport's height, where fitting all 2680 px of the floor would leave it small
      expect(bottomRight.clientY - topLeft.clientY).toBeGreaterThan(box.height * 0.9);
      // Centred: the building with its margin is 1588..2680 x 0..900
      near(screen(2134, 450), { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 });
      expect(getComputedStyle(viewport()).overflow).toBe('hidden');
    });

    it('zooms with the wheel or a pinch around the cursor, from the whole floor up to 400%', () => {
      const at = screen(2000, 350);
      const before = editor.zoom();
      expect(wheel(at, -200).defaultPrevented).toBeTrue(); // the page neither scrolls nor zooms
      expect(editor.zoom()).toBeGreaterThan(before);
      near(screen(2000, 350), at);
      const zoomed = editor.zoom();
      wheel(at, 10, { ctrlKey: true });
      expect(editor.zoom()).toBeLessThan(zoomed);
      near(screen(2000, 350), at);

      for (let i = 0; i < 20; i++) wheel(at, -300);
      expect(editor.zoom()).toBe(4);
      for (let i = 0; i < 40; i++) wheel(at, 300);
      const { clientWidth: w } = viewport();
      expect(editor.zoom()).toBeCloseTo((w / 2680) * 0.95, 5); // all of the floor, west of the building included
      drag(at, 2000, 0); // the empty west of the floor comes into view with the rest
      const box = viewport().getBoundingClientRect();
      expect(screen(0, 0).clientX).toBeGreaterThanOrEqual(box.left);
      expect(screen(2680, 900).clientX).toBeLessThanOrEqual(box.right + 1);
    });

    it('pans when an unselected area is dragged, changing nothing, and never loses the floor', () => {
      const dirty = spyOn(editor.dirtyChange, 'emit');
      editor.zoomAt(4, 300, 200);
      fixture.detectChanges();
      const before = screen(2000, 350);
      drag(before, -60, 25);
      near(screen(2000, 350), { clientX: before.clientX - 60, clientY: before.clientY + 25 });
      expect(editor.draft).toEqual(level5.layout!);
      expect(dirty).not.toHaveBeenCalled();
      expect(editor.selectedId).toBe(''); // the click that ends a pan doesn't select

      const box = viewport().getBoundingClientRect();
      const middle = { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
      for (const [dx, dy] of [[9000, 9000], [-9000, -9000]]) {
        drag(middle, dx, dy);
        expect(screen(0, 0).clientX).toBeLessThanOrEqual(box.left + 0.1);
        expect(screen(0, 0).clientY).toBeLessThanOrEqual(box.top + 0.1);
        expect(screen(2680, 900).clientX).toBeGreaterThanOrEqual(box.right - 0.1);
        expect(screen(2680, 900).clientY).toBeGreaterThanOrEqual(box.bottom - 0.1);
      }
    });

    it('selects an area on a click, then moves it with the pointer at any zoom, in whole floor pixels', () => {
      for (const factor of [1, 3, 0.2]) {
        editor.fit();
        editor.zoomAt(factor, 300, 200);
        fixture.detectChanges();
        editor.selectedId = '';
        fixture.detectChanges();
        const office = area('office');
        const grab = screen(office.x! + 60, office.y! + 70);
        click(grab);
        expect(editor.selectedId).toBe('office');
        const from = { x: office.x!, y: office.y! };
        const pan = editor.pan();

        drag(grab, 30, 20);
        expect(editor.pan()).toEqual(pan); // the map stays put
        expect(office.x).toBe(from.x + Math.round(30 / editor.zoom()));
        expect(office.y).toBe(from.y + Math.round(20 / editor.zoom()));
        near(screen(office.x! + 60, office.y! + 70), { clientX: grab.clientX + 30, clientY: grab.clientY + 20 }, 3);
      }
      expect(area('fitness')).toEqual(level5.layout!.areas[1]); // the room under it never moved
    });

    it('Shift-drag pans over the selected area, and the right button does nothing', () => {
      click(screen(1800, 600)); // Fitness, which fills the view once zoomed in
      expect(editor.selectedId).toBe('fitness');
      editor.zoomAt(4, 300, 200);
      fixture.detectChanges();
      const before = editor.pan();
      const box = viewport().getBoundingClientRect();
      const at = { clientX: box.left + 100, clientY: box.top + 100 };
      drag(at, -40, -30, { shiftKey: true });
      expect(editor.pan()).toEqual({ x: before.x - 40, y: before.y - 30 });
      drag(at, 50, 50, { button: 2 });
      expect(editor.pan()).toEqual({ x: before.x - 40, y: before.y - 30 });
      expect(editor.draft).toEqual(level5.layout!);
    });

    it('keeps the handles the same size on screen, and a corner follows the pointer at any zoom', () => {
      for (const factor of [1, 2.5]) {
        editor.fit();
        fixture.detectChanges();
        const box = viewport().getBoundingClientRect();
        const anchor = screen(1744, 192); // zoomed around Fitness's corner, so it and the office's stay in view
        editor.zoomAt(factor, anchor.clientX - box.left, anchor.clientY - box.top);
        editor.selectedId = 'office';
        fixture.detectChanges();
        const office = area('office');
        const handle = el().querySelector<SVGElement>('[style*="se-resize"]')!.getBoundingClientRect();
        expect(handle.width).toBeCloseTo(16, 0);
        expect(handle.height).toBeCloseTo(16, 0);
        const corner = screen(office.x! + office.width!, office.y! + office.height!);
        near({ clientX: handle.left + 8, clientY: handle.top + 8 }, corner);
        drag(corner, 24, -12);
        near(screen(office.x! + office.width!, office.y! + office.height!), { clientX: corner.clientX + 24, clientY: corner.clientY - 12 }, 2.5);
        expect(Number.isInteger(office.width)).toBeTrue();

        editor.selectedId = 'fitness';
        fixture.detectChanges();
        const dots = el().querySelectorAll<SVGElement>('[style*="crosshair"]');
        expect(dots.length).toBe(4);
        const first = area('fitness').points![0];
        const vertex = screen(first.x, first.y);
        expect(dots[0].getBoundingClientRect().width).toBeCloseTo(18, -1);
        drag(vertex, 10, 15);
        const moved = area('fitness').points!;
        near(screen(moved[0].x, moved[0].y), { clientX: vertex.clientX + 10, clientY: vertex.clientY + 15 }, 2.5);
        expect(moved.slice(1)).toEqual(level5.layout!.areas[1].points!.slice(1)); // only that corner
      }
    });

    it('keeps the area under the pointer when the wheel zooms in the middle of a drag', () => {
      const office = area('office');
      const grab = screen(2000, 350);
      click(grab);
      const from = press(grab);
      moveTo({ clientX: grab.clientX + 20, clientY: grab.clientY });
      wheel({ clientX: grab.clientX + 20, clientY: grab.clientY }, -300);
      const end = { clientX: grab.clientX + 45, clientY: grab.clientY + 10 };
      moveTo(end);
      release(from, end);
      near(screen(office.x! + 100, office.y! + 50), end, 3); // still held where it was grabbed
    });

    it('adds an area in the middle of what is on screen, inside the floor', () => {
      const box = viewport().getBoundingClientRect();
      const middle = { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
      for (const shape of ['rect', 'polygon'] as const) {
        editor.zoomAt(2, 300, 200);
        editor.add(shape);
        fixture.detectChanges();
        const b = editor.bounds(editor.selected!);
        expect([b.width, b.height]).toEqual([200, 150]);
        near(screen(b.x + 100, b.y + 75), middle, 3);
      }

      // Zoomed in on the floor's bottom-right corner, its middle is too close to the edge for 200 x 150
      editor.zoomAt(10, box.width, box.height);
      drag(middle, -9000, -9000, { shiftKey: true });
      editor.add('rect');
      const b = editor.bounds(editor.selected!);
      expect([b.x, b.y]).toEqual([2480, 750]);
    });

    it('keeps the zoom after a save, and fits and deselects on another floor', async () => {
      click(screen(2000, 350));
      editor.zoomAt(3, 300, 200);
      const [zoom, pan] = [editor.zoom(), editor.pan()];
      fixture.componentRef.setInput('floor', structuredClone(level5)); // what a save hands back
      fixture.detectChanges();
      await nextFrame();
      expect([editor.zoom(), editor.pan()]).toEqual([zoom, pan]);
      expect(editor.selectedId).toBe('office');

      fixture.componentRef.setInput('floor', { ...structuredClone(level5), id: 10 });
      fixture.detectChanges();
      await nextFrame();
      expect(editor.zoom()).not.toBe(zoom);
      expect(editor.selectedId).toBe('');
    });

    it('keeps unsaved edits when the same floor is reloaded, but not on another floor', () => {
      const dirty = spyOn(editor.dirtyChange, 'emit');
      editor.field(area('office'), 'name', 'Front desk');
      fixture.componentRef.setInput('floor', structuredClone(level5));
      fixture.detectChanges();
      expect(area('office').name).toBe('Front desk');
      expect(editor.dirty).toBeTrue();
      expect(dirty).toHaveBeenCalledOnceWith(true);

      fixture.componentRef.setInput('floor', { ...structuredClone(level5), id: 10 });
      fixture.detectChanges();
      expect(area('office').name).toBe('Office');
      expect(editor.dirty).toBeFalse();
      expect(dirty.calls.mostRecent().args).toEqual([false]);
    });

    it('shows what the database has when the same floor is reloaded with nothing unsaved', () => {
      const renamed = structuredClone(level5);
      renamed.layout!.areas[2].name = 'Reception';
      fixture.componentRef.setInput('floor', renamed);
      fixture.detectChanges();
      expect(area('office').name).toBe('Reception');
    });

    it('Fit shows the whole floor when it has no areas, or only ones typed off it', () => {
      const wholeFloor = (viewport().clientWidth / 2680) * 0.95;
      editor.draft.areas = [];
      editor.fit();
      expect(editor.zoom()).toBeCloseTo(wholeFloor, 5);
      editor.zoomAt(2, 300, 200);
      editor.add('rect');
      editor.field(editor.selected!, 'x', 99999);
      editor.fit();
      expect(editor.zoom()).toBeCloseTo(wholeFloor, 5);
    });
  });
});
