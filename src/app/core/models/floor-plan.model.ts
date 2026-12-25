export interface FloorArea {
  id: string;
  name: string;
  kind: string;
  shape: 'rect' | 'polygon';
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  points?: { x: number; y: number }[];
}
export interface FloorLayout {
  version: 1;
  areas: FloorArea[];
}
export interface FloorPlanEquipment {
  id: number;
  code: string;
  name: string;
  status: string;
  imageUrl?: string | null;
  exercise: string;
  floorX: number | null;
  floorY: number | null;
  floorLabel: string | null;
  floorPlanId: number | null;
  /** Copies on a floor map only: the machine (catalog type) this is a copy of, and its number. */
  typeId?: number | null;
  copy?: number | null;
  /** A copy's marker width in floor pixels; null for the default. */
  floorSize?: number | null;
}

/** The status the backend gives copies, which are spots on a map, not machines with live status. */
export const COPY_STATUS = 'No live status';

export interface FloorPlan {
  layout?: FloorLayout | null;
  illustrative?: boolean;
  id: number;
  name: string;
  imageUrl: string | null;
  width: number;
  height: number;
  floorNumber: number;
  equipment: FloorPlanEquipment[];
}

export interface CreateFloorPlanRequest {
  name: string;
  width: number;
  height: number;
  floorNumber: number;
}

/** One copy in a floor's save: `equipmentId` is its machine (type), `copy` its number, `floorSize` its marker width. */
export interface EquipmentPosition {
  equipmentId: number;
  copy: number;
  floorX: number;
  floorY: number;
  floorSize: number;
}
