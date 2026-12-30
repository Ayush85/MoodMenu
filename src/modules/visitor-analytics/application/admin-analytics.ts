import { DomainError } from "../../shared/domain/errors";
import type { Clock } from "../../shared/application/ports";
import { ACTIVITY_KINDS, mergeActivity, type ActivityCursor, type ActivityKind } from "../domain/activity";
import { bucketStarts, buildPeriod, type Range } from "../domain/period";
import type { AnalyticsRepository, Scope } from "../ports/analytics-repository";

const LIVE_MS = 5 * 60 * 1000;
export const ACTIVITY_PAGE_SIZE = 30;

export type AdminActor = { readonly id?: string; readonly role?: string };

function requireSuperAdmin(actor: AdminActor | undefined): void {
  if (!actor?.id || actor.role !== "SUPER_ADMIN") {
    throw new DomainError("FORBIDDEN", "Forbidden");
  }
}

/** Every read here is for the super admin alone. */
export class AdminAnalyticsService {
  constructor(
    private readonly repository: AnalyticsRepository,
    private readonly clock: Clock = { now: () => new Date() },
  ) {}

  async overview(actor: AdminActor | undefined, input: { range: Range; restaurantId: string | null }) {
    requireSuperAdmin(actor);
    const { repository } = this;
    const scope: Scope = { restaurantId: input.restaurantId };
    const now = this.clock.now();
    const period = buildPeriod(input.range, now);
    const live = new Date(now.getTime() - LIVE_MS);

    const restaurant = scope.restaurantId ? await repository.findRestaurant(scope.restaurantId) : null;
    if (scope.restaurantId && !restaurant) throw new DomainError("NOT_FOUND", "Restaurant not found");

    const [since, liveVisits, totals, previous, series, breakdown, restaurants, dishes, tables, accounts] =
      await Promise.all([
        repository.trackingSince(),
        repository.liveVisits(scope, live),
        repository.totals(scope, period.start, period.end),
        repository.totals(scope, period.previousStart, period.previousEnd),
        repository.series(scope, period),
        repository.breakdown(scope, period.start, period.end),
        restaurant ? null : repository.restaurants(period.start, period.end),
        restaurant ? repository.topDishes(restaurant.id, period.start, period.end) : null,
        restaurant ? repository.tables(restaurant.id, period.start, period.end) : null,
        restaurant ? null : repository.accounts(live),
      ]);

    // Visits can only be compared once they were counted for the whole earlier
    // period; before that "up 900%" would only mean that counting had begun.
    const visitsComparable = since !== null && since <= period.previousStart;

    return {
      restaurant,
      range: period.range,
      unit: period.unit,
      buckets: bucketStarts(period),
      countingSince: since?.toISOString() ?? null,
      countingCoversRange: since !== null && since <= period.start,
      liveVisits,
      totals,
      previous: {
        visitors: visitsComparable ? previous.visitors : null,
        visits: visitsComparable ? previous.visits : null,
        orders: previous.orders,
        sales: previous.sales,
      },
      series,
      ...breakdown,
      restaurants,
      dishes,
      tables,
      accounts,
    };
  }

  async activity(
    actor: AdminActor | undefined,
    input: { kind: ActivityKind | null; restaurantId: string | null; cursor: ActivityCursor | null; limit?: number },
  ) {
    requireSuperAdmin(actor);
    const limit = Math.min(Math.max(input.limit ?? ACTIVITY_PAGE_SIZE, 1), ACTIVITY_PAGE_SIZE);
    const kinds = input.kind ? [input.kind] : ACTIVITY_KINDS;
    // A few spare rows cover entries that share the cursor's exact timestamp.
    const lists = await Promise.all(kinds.map((kind) =>
      this.repository.activity(kind, { restaurantId: input.restaurantId }, input.cursor, limit + 10)));
    return mergeActivity(lists, input.cursor, limit);
  }
}

export type AdminOverview = Awaited<ReturnType<AdminAnalyticsService["overview"]>>;
