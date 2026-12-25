import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SavedEquipment } from '../models/equipment.model';
import { EquipmentService } from './equipment.service';

describe('EquipmentService', () => {
  const rack = { name: 'Squat Rack', code: 'SQ1', status: 'Available' as const };
  const saved = { ...rack, id: 42, deleted: false, exercises: [] };
  const photo = new Blob(['jpeg'], { type: 'image/jpeg' });
  let service: EquipmentService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(EquipmentService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  const expectRequest = (method: string, path: string) =>
    http.expectOne((r) => r.method === method && r.url.endsWith(path));

  it('asks for more machines than the gym has', () => {
    service.getAll().subscribe();
    expect(expectRequest('GET', '/admin/equipment').request.params.get('size')).toBe('1000');
  });

  it('adds a machine first, then uploads its picture', () => {
    let result: SavedEquipment | undefined;
    service.create({ ...rack, photo }).subscribe((r) => (result = r));
    const create = expectRequest('POST', '/admin/equipment');
    expect(create.request.body).toEqual(rack);
    create.flush(saved);

    const upload = expectRequest('POST', '/admin/equipment/42/photo');
    expect((upload.request.body as FormData).get('file')).toBeInstanceOf(File);
    upload.flush({ ...saved, imageUrl: '/api/machines/42/photo?v=1' });
    expect(result!.imageUrl).toBe('/api/machines/42/photo?v=1');
    expect(result!.photoFailed).toBeUndefined();
  });

  it('removes a picture for null, and leaves it alone when nothing was said about it', () => {
    service.update(42, { name: 'Power Rack', photo: null }).subscribe();
    const update = expectRequest('PUT', '/admin/equipment/42');
    expect(update.request.body).toEqual({ name: 'Power Rack' });
    update.flush(saved);
    expectRequest('DELETE', '/admin/equipment/42/photo').flush(saved);

    service.update(42, { name: 'Power Rack' }).subscribe();
    expectRequest('PUT', '/admin/equipment/42').flush(saved);
  });

  it('still reports the machine as saved when only its picture fails', () => {
    let result: SavedEquipment | undefined;
    service.create({ ...rack, photo }).subscribe((r) => (result = r));
    expectRequest('POST', '/admin/equipment').flush(saved);
    expectRequest('POST', '/admin/equipment/42/photo').flush(null, { status: 500, statusText: 'Server Error' });
    expect(result).toEqual({ ...saved, photoFailed: true });
  });
});
