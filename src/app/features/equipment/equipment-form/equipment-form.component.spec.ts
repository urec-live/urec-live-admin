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
    expect(el.textContent).toContain("Equipment codes can't be changed");
    fixture.componentInstance.form.patchValue({ name: 'Power Rack', status: 'Out of Order' });
    fixture.componentInstance.submit();
    expect(dialogRef.close).toHaveBeenCalledWith({ name: 'Power Rack', status: 'Out of Order' });
  });

  describe('picture', () => {
    const rack = { name: 'Squat Rack', code: 'SQ1', status: 'Available' as const };
    const withPhoto = { ...rack, imageUrl: '/api/machines/42/photo?v=1' };
    const button = (el: HTMLElement, label: string) =>
      Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === label);
    const choose = async (opened: ReturnType<typeof open>, file: File) => {
      const input = opened.el.querySelector<HTMLInputElement>('input[type="file"]')!;
      const files = new DataTransfer();
      files.items.add(file);
      input.files = files.files;
      await opened.fixture.componentInstance.choosePhoto(input);
      opened.fixture.detectChanges();
    };
    const png = async (width: number, height: number) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      return new File([await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!)))], 'rack.png', { type: 'image/png' });
    };

    it('shows the current picture and leaves it out of a save that changes something else', () => {
      const { fixture, dialogRef, el } = open({ equipment: withPhoto });
      expect(el.querySelector('img')!.src).toBe('http://localhost:8080/api/machines/42/photo?v=1');
      expect(button(el, 'Replace picture')).toBeTruthy();
      fixture.componentInstance.submit();
      expect(dialogRef.close).toHaveBeenCalledWith({ name: 'Squat Rack', status: 'Available' });
    });

    it('previews a chosen picture and saves it as a JPEG of at most 1600 px', async () => {
      const opened = open({ equipment: rack });
      expect(opened.el.querySelector('img')).toBeNull();
      expect(button(opened.el, 'Remove')).toBeUndefined();
      await choose(opened, await png(3200, 800));
      expect(opened.el.querySelector('img')!.src).toMatch(/^blob:/);
      opened.fixture.componentInstance.submit();

      const { photo } = opened.dialogRef.close.calls.mostRecent().args[0];
      expect(photo.type).toBe('image/jpeg');
      const saved = await createImageBitmap(photo);
      expect([saved.width, saved.height]).toEqual([1600, 400]);
    });

    it('removes the current picture on save, and forgets one that was only just chosen', async () => {
      const existing = open({ equipment: withPhoto });
      button(existing.el, 'Remove')!.click();
      existing.fixture.detectChanges();
      expect(existing.el.querySelector('img')).toBeNull();
      existing.fixture.componentInstance.submit();
      expect(existing.dialogRef.close).toHaveBeenCalledWith({ name: 'Squat Rack', status: 'Available', photo: null });

      TestBed.resetTestingModule();
      const fresh = open({ equipment: rack });
      await choose(fresh, await png(10, 10));
      button(fresh.el, 'Remove')!.click();
      fresh.fixture.componentInstance.submit();
      expect(fresh.dialogRef.close).toHaveBeenCalledWith({ name: 'Squat Rack', status: 'Available' });
    });

    it("says so when the file isn't a picture, keeping the current one", async () => {
      const opened = open({ equipment: withPhoto });
      await choose(opened, new File(['not a picture'], 'notes.heic', { type: 'image/heic' }));
      expect(opened.el.querySelector('[role="alert"]')!.textContent).toContain("can't be read as a picture");
      expect(opened.el.querySelector('img')!.src).toContain('/api/machines/42/photo');
      opened.fixture.componentInstance.submit();
      expect(opened.dialogRef.close).toHaveBeenCalledWith({ name: 'Squat Rack', status: 'Available' });
    });
  });
});
