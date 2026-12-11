import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { EquipmentFormComponent, EquipmentFormData } from './equipment-form.component';

describe('Equipment form', () => {
  const open = (data: EquipmentFormData) => {
    const dialogRef = jasmine.createSpyObj<MatDialogRef<EquipmentFormComponent>>('MatDialogRef', ['close']);
    TestBed.configureTestingModule({
      imports: [EquipmentFormComponent],
      providers: [
        provideNoopAnimations(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: dialogRef },
      ],
    });
    const fixture = TestBed.createComponent(EquipmentFormComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    return { fixture, dialogRef, el, code: el.querySelector<HTMLInputElement>('input[formcontrolname="code"]')! };
  };

  it('adds a machine with a name, a code and a status', () => {
    const { fixture, dialogRef, code } = open({});
    expect(code.disabled).toBeFalse();
    fixture.componentInstance.form.patchValue({ name: 'Hip Thrust', code: 'HT1' });
    fixture.componentInstance.submit();
    expect(dialogRef.close).toHaveBeenCalledWith({ name: 'Hip Thrust', code: 'HT1', status: 'Available' });
  });

  it("edits a machine's name and status, showing its code greyed out since the backend keeps it", () => {
    const { fixture, dialogRef, el, code } = open({ equipment: { name: 'Squat Rack', code: 'SQ1', status: 'Available' } });
    expect(code.disabled).toBeTrue();
    expect(code.value).toBe('SQ1');
    expect(el.textContent).toContain("Can't be changed: QR stickers use it");
    fixture.componentInstance.form.patchValue({ name: 'Power Rack', status: 'Out of Order' });
    fixture.componentInstance.submit();
    expect(dialogRef.close).toHaveBeenCalledWith({ name: 'Power Rack', status: 'Out of Order' });
  });
});
