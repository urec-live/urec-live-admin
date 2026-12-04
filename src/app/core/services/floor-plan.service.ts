import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  FloorPlan,
  FloorLayout,
  FloorPlanEquipment,
  CreateFloorPlanRequest,
  EquipmentPosition,
} from '../models/floor-plan.model';

const LAYOUT_KEY = 'floorMap.layout';

@Injectable({ providedIn: 'root' })
export class FloorPlanService {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/admin/floor-plans`;

  /**
   * Dev builds only. On: machine positions load from and save to the backend repo's
   * venue/equipment-locations.json ("X-Map-Layout: local") instead of the database.
   */
  readonly local = signal(
    !environment.production && localStorage.getItem(LAYOUT_KEY) === 'local',
  );

  setLocal(on: boolean) {
    this.local.set(on);
    localStorage.setItem(LAYOUT_KEY, on ? 'local' : 'cloud');
  }

  /** Options for requests about machine positions */
  private layout() {
    return this.local() ? { headers: { 'X-Map-Layout': 'local' } } : {};
  }

  getAll(): Observable<FloorPlan[]> {
    return this.http.get<FloorPlan[]>(this.base, this.layout());
  }

  getUnassignedEquipment(): Observable<FloorPlanEquipment[]> {
    return this.http.get<FloorPlanEquipment[]>(
      `${this.base}/unassigned-equipment`,
      this.layout(),
    );
  }

  create(req: CreateFloorPlanRequest): Observable<FloorPlan> {
    return this.http.post<FloorPlan>(this.base, req);
  }

  update(
    id: number,
    body: Partial<CreateFloorPlanRequest>,
  ): Observable<FloorPlan> {
    return this.http.put<FloorPlan>(`${this.base}/${id}`, body);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  updateEquipmentPositions(
    floorId: number,
    positions: EquipmentPosition[],
  ): Observable<FloorPlan> {
    return this.http.put<FloorPlan>(
      `${this.base}/${floorId}/equipment`,
      positions,
      this.layout(),
    );
  }

  updateLayout(floorId: number, layout: FloorLayout): Observable<FloorPlan> {
    return this.http.put<FloorPlan>(`${this.base}/${floorId}/layout`, layout);
  }

  removeEquipmentFromFloor(
    floorId: number,
    equipmentId: number,
  ): Observable<void> {
    return this.http.delete<void>(
      `${this.base}/${floorId}/equipment/${equipmentId}`,
      this.layout(),
    );
  }
}
