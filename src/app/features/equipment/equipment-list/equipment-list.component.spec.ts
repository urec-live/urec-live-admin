import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { Equipment } from '../../../core/models/equipment.model';
import { EquipmentService } from '../../../core/services/equipment.service';
import { EquipmentListComponent } from './equipment-list.component';

describe('EquipmentListComponent', () => {
  it('shows each picture, a camera button where one is missing, and searches past a machine without a code', () => {
    const machine = (id: number, name: string, code: string | null, imageUrl: string | null) =>
      ({ id, name, code, imageUrl, status: 'Available', deleted: false, exercises: [] }) as unknown as Equipment;
    const service = jasmine.createSpyObj<EquipmentService>('EquipmentService', ['getAll']);
    service.getAll.and.returnValue(of([
      machine(1, 'Squat Rack', 'SQ1', '/api/machines/1/photo?v=1'),
      machine(2, 'Flat Bench', null, 'https://via.placeholder.com/150'),
    ]));
    TestBed.configureTestingModule({
      imports: [EquipmentListComponent],
      providers: [provideNoopAnimations(), { provide: EquipmentService, useValue: service }],
    });
    const fixture = TestBed.createComponent(EquipmentListComponent);
    fixture.detectChanges();
    const rows = (): HTMLElement[] => Array.from(fixture.nativeElement.querySelectorAll('tr.mat-mdc-row'));

    expect(rows()[0].querySelector('img')!.src).toBe('http://localhost:8080/api/machines/1/photo?v=1');
    expect(rows()[0].querySelector('button')!.getAttribute('aria-label')).toBe('Change the picture of Squat Rack');
    expect(rows()[1].querySelector('img')).toBeNull();
    expect(rows()[1].querySelector('button')!.getAttribute('aria-label')).toBe('Add a picture of Flat Bench');

    fixture.componentInstance.searchTerm = 'bench';
    fixture.componentInstance.applyFilter();
    fixture.detectChanges();
    expect(rows().map((r) => r.querySelector('.mat-column-name')!.textContent!.trim())).toEqual(['Flat Bench']);
  });
});

describe('EquipmentListComponent statuses', () => {
  let component: EquipmentListComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: EquipmentService, useValue: jasmine.createSpyObj('EquipmentService', ['getAll']) }],
    });
    component = TestBed.runInInjectionContext(() => new EquipmentListComponent());
  });

  it('can filter by Out of Order', () => {
    expect(component.statuses).toContain('Out of Order');
  });

  it('shows Out of Order as a grey chip', () => {
    expect(component.statusClass('Out of Order')).toBe('bg-gray-200 text-gray-700');
    expect(component.statusClass('Available')).toBe('bg-green-100 text-green-700');
  });
});
