import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FloorPlanService } from './floor-plan.service';

describe('FloorPlanService local layout', () => {
  let service: FloorPlanService;
  let http: HttpTestingController;
  const header = (url: string) => {
    const req = http.expectOne((r) => r.url.endsWith(url));
    req.flush(null);
    return req.request.headers.get('X-Map-Layout');
  };
  const create = () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(FloorPlanService);
    http = TestBed.inject(HttpTestingController);
  };

  beforeEach(() => {
    localStorage.removeItem('floorMap.layout');
    create();
  });
  afterEach(() => {
    http.verify();
    localStorage.removeItem('floorMap.layout');
  });

  it('asks for the database positions until the switch is on', () => {
    expect(service.local()).toBeFalse();
    service.getAll().subscribe();
    expect(header('/admin/floor-plans')).toBeNull();
  });

  it('sends X-Map-Layout: local on every machine-position request while on', () => {
    service.setLocal(true);
    service.getAll().subscribe();
    expect(header('/admin/floor-plans')).toBe('local');
    service.getUnassignedEquipment().subscribe();
    expect(header('/unassigned-equipment')).toBe('local');
    service.updateEquipmentPositions(7, [{ equipmentId: 1, floorX: 2, floorY: 3 }]).subscribe();
    expect(header('/7/equipment')).toBe('local');
    service.removeEquipmentFromFloor(7, 1).subscribe();
    expect(header('/7/equipment/1')).toBe('local');
  });

  it('remembers the switch after a reload', () => {
    service.setLocal(true);
    create();
    expect(service.local()).toBeTrue();
    service.setLocal(false);
    create();
    expect(service.local()).toBeFalse();
  });
});
