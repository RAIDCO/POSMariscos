import type { BaseUnit } from '../domain/format';
import type { Milli } from '../domain/money';

export interface FridgeDto {
  id: string;
  name: string;
}

export type StockMovementKind =
  | 'purchase'
  | 'home_use'
  | 'shrinkage'
  | 'count_in'
  | 'count_out'
  | 'other';

/** One line of the entries-and-exits log. Written automatically; nobody fills it in. */
export interface StockMovementDto {
  id: string;
  kind: StockMovementKind;
  productId: string;
  productName: string;
  productIcon: string | null;
  productPhotoAt: string | null;
  baseUnit: BaseUnit;
  qtyMilli: Milli;
  /** Only for purchases: how much of what came in is still there. */
  remainingMilli: Milli | null;
  at: string;
  workerName: string | null;
  supplierName: string | null;
  presentationName: string | null;
  fridgeName: string | null;
  note: string | null;
}

export interface DemoDataStatusDto {
  present: boolean;
  salesCount: number;
}

export interface DateRangeInput {
  /** Inclusive start / exclusive end, ISO UTC. null means "no limit". */
  fromIso: string | null;
  toIso: string | null;
}
