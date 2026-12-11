import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FloorPlanService } from './floor-plan.service';

describe('FloorPlanService', () => {
  it("saves a floor's whole list of copies, each as its machine and number", () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const copies = [{ equipmentId: 42, copy: 2, floorX: 100, floorY: 120, floorSize: 40 }];

    TestBed.inject(FloorPlanService).updateEquipmentPositions(7, copies).subscribe();

    const req = http.expectOne((r) => r.url.endsWith('/admin/floor-plans/7/equipment'));
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(copies);
    expect(req.request.headers.has('X-Map-Layout')).toBeFalse();
    req.flush(null);
    http.verify();
  });
});
