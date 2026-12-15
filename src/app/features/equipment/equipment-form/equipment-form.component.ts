import { Component, inject, OnInit } from '@angular/core';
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
import {
  Equipment,
  EquipmentStatus,
  CreateEquipmentRequest,
} from '../../../core/models/equipment.model';

export interface EquipmentFormData {
  /** The machine to edit (the Floor Map's catalog has only these fields); none adds one. */
  equipment?: Pick<Equipment, 'name' | 'code' | 'status'>;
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
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button (click)="dialogRef.close()">Cancel</button>
      <button
        mat-flat-button
        color="primary"
        (click)="submit()"
        [disabled]="form.invalid"
      >
        {{ isEdit ? 'Save Changes' : 'Add Equipment' }}
      </button>
    </mat-dialog-actions>
  `,
})
export class EquipmentFormComponent implements OnInit {
  readonly dialogRef = inject(MatDialogRef<EquipmentFormComponent>);
  readonly data = inject<EquipmentFormData>(MAT_DIALOG_DATA);
  private fb = inject(FormBuilder);

  statuses: EquipmentStatus[] = ['Available', 'In Use', 'Reserved', 'Out of Order'];
  form!: FormGroup;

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

  submit(): void {
    if (this.form.invalid) return;
    this.dialogRef.close(this.form.value as CreateEquipmentRequest);
  }
}
