import { Exercise } from './exercise.model';

/** 'Out of Order' blocks member check-ins; only admins can set it. */
export type EquipmentStatus = 'Available' | 'In Use' | 'Reserved' | 'Out of Order';

export interface Equipment {
  id: number;
  code: string;
  name: string;
  status: EquipmentStatus;
  imageUrl?: string | null;
  deleted: boolean;
  exercises: Exercise[];
}

/** A machine as `EquipmentService` saved it. `photoFailed`: everything was saved except the picture. */
export type SavedEquipment = Equipment & { photoFailed?: true };

interface PhotoChange {
  /** The picture to upload, null to remove the current one, or left out to keep it. */
  photo?: Blob | null;
}

export interface CreateEquipmentRequest extends PhotoChange {
  name: string;
  code: string;
  status: EquipmentStatus;
}

export interface UpdateEquipmentRequest extends PhotoChange {
  name?: string;
  code?: string;
  status?: EquipmentStatus;
}
