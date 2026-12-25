import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { ChatReportStore } from '../../core/services/chat-report-store.service';
import { EquipmentIssueService } from '../../core/services/equipment-issue.service';
import { EquipmentIssueStore } from '../../core/services/equipment-issue-store.service';
import { HelpRequestStore } from '../../core/services/help-request-store.service';
import { FloorPlanService } from '../../core/services/floor-plan.service';
import { EquipmentService } from '../../core/services/equipment.service';
import { FloorPlan, FloorPlanEquipment } from '../../core/models/floor-plan.model';
import { ShellComponent } from '../../shared/components/shell/shell.component';
import { FloorMapEditorComponent } from './floor-map-editor.component';

/** The Floor Map inside the real shell and global styles (Karma loads them), measured in Chrome. */
describe('Floor map in the dashboard', () => {
  const floor: FloorPlan = {
    id: 7, name: 'Level 1', width: 2000, height: 1200, floorNumber: 1, imageUrl: null, equipment: [], layout: null,
  };
  // The map demo's 160 machines, all unassigned: a list far taller than the window.
  const unassigned: FloorPlanEquipment[] = Array.from({ length: 160 }, (_, i) => ({
    id: i + 1, code: `M${i}`, name: `Machine ${i}`, status: 'Available', exercise: 'Squat',
    floorX: null, floorY: null, floorLabel: null, floorPlanId: null,
  }));

  // Karma runs specs in an iframe of about 740×430, too small for both sidebars and a map. Make it laptop-sized.
  const frame = window.frameElement as HTMLElement | null;
  const frameStyle = frame?.getAttribute('style') ?? '';
  beforeEach(() => frame?.setAttribute('style', `${frameStyle};width:1280px;height:720px`));
  afterEach(() => frame?.setAttribute('style', frameStyle));

  it('keeps the map inside the window, so Fit shows the floor', async () => {
    const service = jasmine.createSpyObj<FloorPlanService>('FloorPlanService', ['getAll', 'getUnassignedEquipment']);
    service.getAll.and.returnValue(of([floor]));
    service.getUnassignedEquipment.and.returnValue(of(unassigned));
    TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideRouter([{ path: 'floor-map', component: FloorMapEditorComponent }]),
        provideNoopAnimations(),
        { provide: FloorPlanService, useValue: service },
        { provide: EquipmentService, useValue: jasmine.createSpyObj('EquipmentService', ['create']) },
        { provide: EquipmentIssueStore, useValue: jasmine.createSpyObj('EquipmentIssueStore', ['start', 'stop']) },
        {
          provide: ChatReportStore,
          useValue: jasmine.createSpyObj('ChatReportStore', ['start', 'stop'], { openMessages: signal(0) }),
        },
        {
          provide: HelpRequestStore,
          useValue: jasmine.createSpyObj('HelpRequestStore', ['start', 'stop'], { needsStaffCount: signal(0) }),
        },
        { provide: EquipmentIssueService, useValue: { summary: signal(null) } },
        { provide: AuthService, useValue: { getUsername: () => 'admin', getEmail: () => '', logout: () => {} } },
      ],
    });
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/floor-map');
    fixture.detectChanges();
    await new Promise((resolve) => requestAnimationFrame(resolve)); // the floor's first fit
    fixture.detectChanges();

    const editor = fixture.debugElement.query((d) => d.componentInstance instanceof FloorMapEditorComponent)
      .componentInstance as FloorMapEditorComponent;
    editor.fit();
    // The dashboard fills the window (the shell is h-screen); Jasmine's report sits above it in Karma.
    const dashboard = fixture.nativeElement.querySelector('mat-sidenav-container').getBoundingClientRect();
    const map = editor.viewportRef!.nativeElement.getBoundingClientRect();
    expect(map.height).toBeGreaterThan(100);
    expect(map.bottom).toBeLessThanOrEqual(dashboard.bottom + 1);
    const middle = map.top + editor.pan().y + (floor.height / 2) * editor.zoom();
    expect(middle).toBeGreaterThan(map.top);
    expect(middle).toBeLessThan(dashboard.bottom);

    // Rooms & places: the same, and as wide as the window leaves it (its floor is wider than that at 100%)
    editor.setMode('areas');
    fixture.detectChanges();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    fixture.detectChanges();
    const rooms = fixture.nativeElement.querySelector('app-floor-layout-editor') as HTMLElement;
    const drawing = rooms.querySelector('svg')!.getBoundingClientRect();
    const shown = rooms.querySelector('svg')!.parentElement!.getBoundingClientRect();
    expect(shown.bottom).toBeLessThanOrEqual(dashboard.bottom + 1);
    expect(shown.height).toBeGreaterThan(100);
    expect(rooms.getBoundingClientRect().right).toBeLessThanOrEqual(dashboard.right + 1);
    expect(drawing.left).toBeGreaterThanOrEqual(shown.left);
    expect(drawing.right).toBeLessThanOrEqual(shown.right);
    expect(drawing.top).toBeGreaterThanOrEqual(shown.top);
    expect(drawing.bottom).toBeLessThanOrEqual(shown.bottom);
  });
});
