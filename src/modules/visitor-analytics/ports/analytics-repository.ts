import type { ActivityCursor, ActivityEntry, ActivityKind } from "../domain/activity";
import type { Period } from "../domain/period";
import type { VisitAction, VisitDevice, VisitSource } from "../domain/visit";

/** restaurantId null means the whole platform. */
export type Scope = { readonly restaurantId: string | null };

export type Totals = {
  readonly visitors: number;
  readonly returningVisitors: number;
  readonly visits: number;
  readonly orders: number;
  readonly guestOrders: number;
  readonly sales: number;
  readonly calls: number;
};

export type Series = {
  readonly visitors: number[];
  readonly visits: number[];
  readonly orders: number[];
  readonly sales: number[];
};

export type Breakdown = {
  readonly sources: Partial<Record<VisitSource, number>>;
  readonly devices: Partial<Record<VisitDevice, number>>;
  /** Visits in which the guest did this at least once. */
  readonly actions: Partial<Record<VisitAction, number>>;
  /** Visits by hour of the day, Nepal time, 0 to 23. */
  readonly hours: number[];
  /** Median length of a visit, in seconds. */
  readonly typicalStay: number;
};

export type RestaurantRow = {
  readonly id: string;
  readonly name: string;
  readonly city: string;
  readonly visitors: number;
  readonly visits: number;
  readonly orders: number;
  readonly sales: number;
};

export type DishRow = { readonly name: string; readonly views: number; readonly adds: number };
export type TableRow = { readonly number: number; readonly visits: number; readonly orders: number };

export type Accounts = {
  readonly restaurants: number;
  readonly owners: number;
  readonly staff: number;
  readonly superAdmins: number;
  readonly dishes: number;
  readonly categories: number;
  readonly onlineNow: number;
};

export interface AnalyticsRepository {
  findRestaurant(id: string): Promise<{ id: string; name: string; city: string; slug: string } | null>;
  trackingSince(): Promise<Date | null>;
  liveVisits(scope: Scope, since: Date): Promise<number>;
  totals(scope: Scope, start: Date, end: Date): Promise<Totals>;
  series(scope: Scope, period: Period): Promise<Series>;
  breakdown(scope: Scope, start: Date, end: Date): Promise<Breakdown>;
  restaurants(start: Date, end: Date): Promise<RestaurantRow[]>;
  topDishes(restaurantId: string, start: Date, end: Date): Promise<DishRow[]>;
  tables(restaurantId: string, start: Date, end: Date): Promise<TableRow[]>;
  accounts(onlineSince: Date): Promise<Accounts>;
  activity(kind: ActivityKind, scope: Scope, before: ActivityCursor | null, take: number): Promise<ActivityEntry[]>;
}
