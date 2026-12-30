import type { VisitAction, VisitDevice, VisitSource } from "../domain/visit";

export type VisitTarget = {
  readonly restaurantId: string;
  readonly customDomain: string | null;
  readonly tableQrVersion: number | null;
};

export type VisitRecord = {
  readonly id: string;
  readonly restaurantId: string;
  readonly visitorId: string;
  readonly source: VisitSource;
  readonly device: VisitDevice;
  readonly tableNumber: number | null;
  readonly at: Date;
};

export interface VisitRepository {
  /** null when the restaurant doesn't exist or is suspended. */
  findTarget(slug: string, tableNumber: number | null): Promise<VisitTarget | null>;
  /** Start the visit, or extend it. False when the id belongs to another visitor. */
  saveVisit(visit: VisitRecord): Promise<boolean>;
  /** Saved once per visit, type and dish. Ignores a dish of another restaurant. */
  saveAction(action: {
    readonly visitId: string;
    readonly restaurantId: string;
    readonly type: VisitAction;
    readonly itemId: string | null;
    readonly at: Date;
  }): Promise<void>;
}
