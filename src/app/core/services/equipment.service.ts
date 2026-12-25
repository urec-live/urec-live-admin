import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, map, of, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Equipment,
  SavedEquipment,
  CreateEquipmentRequest,
  UpdateEquipmentRequest,
} from '../models/equipment.model';
import { PagedResponse } from '../models/analytics.model';

@Injectable({ providedIn: 'root' })
export class EquipmentService {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/admin/equipment`;

  /** Every machine: the gym has over 200, and one past the limit couldn't be edited. */
  getAll(size = 1000): Observable<Equipment[]> {
    return this.http
      .get<Equipment[] | PagedResponse<Equipment>>(this.base, { params: { size } })
      .pipe(map((res) => (Array.isArray(res) ? res : res.content)));
  }

  create({ photo, ...req }: CreateEquipmentRequest): Observable<SavedEquipment> {
    return this.http.post<Equipment>(this.base, req).pipe(switchMap((saved) => this.savePhoto(saved, photo)));
  }

  update(id: number, { photo, ...req }: UpdateEquipmentRequest): Observable<SavedEquipment> {
    return this.http.put<Equipment>(`${this.base}/${id}`, req).pipe(switchMap((saved) => this.savePhoto(saved, photo)));
  }

  /** The picture is saved after its machine, since a new machine has no id before that. */
  private savePhoto(saved: Equipment, photo?: Blob | null): Observable<SavedEquipment> {
    if (photo === undefined) return of(saved);
    const url = `${this.base}/${saved.id}/photo`;
    const file = new FormData();
    if (photo) file.append('file', photo, 'photo.jpg');
    return (photo ? this.http.post<Equipment>(url, file) : this.http.delete<Equipment>(url)).pipe(
      catchError(() => of({ ...saved, photoFailed: true as const })),
    );
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
