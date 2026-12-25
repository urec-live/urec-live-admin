import { Component, inject, OnDestroy, OnInit, signal } from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  Validators,
  ReactiveFormsModule,
} from '@angular/forms';
import {
  MAT_DIALOG_DATA,
  MatDialogRef,
  MatDialogModule,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { photoUrl, shrinkPhoto } from '../../../shared/machine-photo';
import {
  Equipment,
  EquipmentStatus,
  CreateEquipmentRequest,
} from '../../../core/models/equipment.model';

export interface EquipmentFormData {
  /** The machine to edit (the Floor Map's catalog has only these fields); none adds one. */
  equipment?: Pick<Equipment, 'name' | 'code' | 'status' | 'imageUrl'>;
}

@Component({
  selector: 'app-equipment-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
  ],
  template: `
    <h2 mat-dialog-title>{{ isEdit ? 'Edit Equipment' : 'Add Equipment' }}</h2>
    <mat-dialog-content class="min-w-[400px]">
      <form [formGroup]="form" class="flex flex-col gap-4 pt-2">
        <mat-form-field appearance="outline">
          <mat-label>Name</mat-label>
          <input matInput formControlName="name" placeholder="e.g. Treadmill #1" />
          @if (form.controls['name'].hasError('required')) {
            <mat-error>Name is required</mat-error>
          }
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Equipment Code</mat-label>
          <input matInput formControlName="code" placeholder="e.g. TRM-001" />
          <mat-hint>{{ isEdit ? "Equipment codes can't be changed" : 'Unique identifier for this equipment' }}</mat-hint>
          @if (form.controls['code'].hasError('required')) {
            <mat-error>Code is required</mat-error>
          }
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Maintenance</mat-label>
          <mat-select
            [value]="form.controls['status'].value === 'Out of Order' ? 'Out of Order' : 'Available'"
            (selectionChange)="form.controls['status'].setValue($event.value)"
          >
            <mat-option value="Available">In service</mat-option>
            <mat-option value="Out of Order">Out of order</mat-option>
          </mat-select>
        </mat-form-field>

        <div class="flex items-center gap-4">
          @if (preview(); as url) {
            <img
              [src]="url"
              alt="This machine's picture"
              class="h-24 w-24 shrink-0 rounded-lg object-cover"
              (error)="preview.set(null)"
            />
          } @else {
            <div class="flex h-24 w-24 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-400">
              <mat-icon>photo_camera</mat-icon>
            </div>
          }
          <div>
            <p class="mb-2 text-sm text-gray-500">
              Members see this picture when they tap the machine on the map. Without one, they see a drawing.
            </p>
            <input #file type="file" accept="image/*" hidden (change)="choosePhoto(file)" />
            <button mat-stroked-button type="button" [disabled]="reading()" (click)="file.click()">
              {{ preview() ? 'Replace picture' : 'Upload picture' }}
            </button>
            @if (preview()) {
              <button mat-button type="button" color="warn" [disabled]="reading()" (click)="removePhoto()">Remove</button>
            }
            @if (photoError()) {
              <p role="alert" class="mt-2 text-sm text-red-700">{{ photoError() }}</p>
            }
          </div>
        </div>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button (click)="dialogRef.close()">Cancel</button>
      <button
        mat-flat-button
        color="primary"
        (click)="submit()"
        [disabled]="form.invalid || reading()"
      >
        {{ isEdit ? 'Save Changes' : 'Add Equipment' }}
      </button>
    </mat-dialog-actions>
  `,
})
export class EquipmentFormComponent implements OnInit, OnDestroy {
  readonly dialogRef = inject(MatDialogRef<EquipmentFormComponent>);
  readonly data = inject<EquipmentFormData>(MAT_DIALOG_DATA);
  private fb = inject(FormBuilder);

  statuses: EquipmentStatus[] = ['Available', 'In Use', 'Reserved', 'Out of Order'];
  form!: FormGroup;

  /** What saving does to the picture: upload this one, remove it (null), or nothing (undefined). */
  private photo?: Blob | null;
  private chosenUrl = '';
  readonly preview = signal(photoUrl(this.data.equipment?.imageUrl));
  readonly reading = signal(false);
  readonly photoError = signal('');

  get isEdit(): boolean {
    return !!this.data.equipment;
  }

  ngOnInit(): void {
    this.form = this.fb.group({
      name: [this.data.equipment?.name ?? '', Validators.required],
      // The backend keeps a machine's code (printed QR stickers use it), so editing shows it greyed out and leaves it out
      code: [{ value: this.data.equipment?.code ?? '', disabled: this.isEdit }, Validators.required],
      status: [this.data.equipment?.status ?? 'Available', Validators.required],
    });
  }

  ngOnDestroy(): void {
    URL.revokeObjectURL(this.chosenUrl);
  }

  async choosePhoto(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = ''; // so the same file can be chosen again
    if (!file) return;
    this.photoError.set('');
    this.reading.set(true);
    try {
      this.photo = await shrinkPhoto(file);
      URL.revokeObjectURL(this.chosenUrl);
      this.chosenUrl = URL.createObjectURL(this.photo);
      this.preview.set(this.chosenUrl);
    } catch {
      this.photoError.set("That file can't be read as a picture. Try a JPEG or PNG.");
    } finally {
      this.reading.set(false);
    }
  }

  removePhoto(): void {
    this.photo = this.data.equipment?.imageUrl ? null : undefined;
    this.photoError.set('');
    this.preview.set(null);
  }

  submit(): void {
    if (this.form.invalid || this.reading()) return;
    const photo = this.photo === undefined ? {} : { photo: this.photo };
    this.dialogRef.close({ ...this.form.value, ...photo } as CreateEquipmentRequest);
  }
}
