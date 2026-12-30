import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { DomainError } from "../../shared/domain/errors";
import type { AnalyticsRepository } from "../ports/analytics-repository";
import { AdminAnalyticsService } from "./admin-analytics";

const now = new Date("2026-12-30T08:00:00.000Z");
const totals = { visitors: 10, returningVisitors: 2, visits: 12, orders: 3, guestOrders: 2, sales: 900, calls: 1 };

function repository(since: Date | null): AnalyticsRepository {
  return {
    findRestaurant: async (id) => (id === "r1" ? { id, name: "Cafe", city: "Kathmandu", slug: "cafe" } : null),
    trackingSince: async () => since,
    liveVisits: async () => 1,
    totals: async () => totals,
    series: async () => ({ visitors: [], visits: [], orders: [], sales: [] }),
    breakdown: async () => ({ sources: {}, devices: {}, actions: {}, hours: [], typicalStay: 0 }),
    restaurants: async () => [],
    topDishes: async () => [],
    tables: async () => [],
    accounts: async () => ({ restaurants: 1, owners: 1, staff: 0, superAdmins: 1, dishes: 0, categories: 0, onlineNow: 0 }),
    activity: async () => [],
  };
}

const service = (since: Date | null) => new AdminAnalyticsService(repository(since), { now: () => now });
const admin = { id: "u1", role: "SUPER_ADMIN" };

test("only the super admin can read stats or activity", async () => {
  const forbidden = (error: unknown) => error instanceof DomainError && error.code === "FORBIDDEN";
  for (const actor of [undefined, { role: "SUPER_ADMIN" }, { id: "u2", role: "ADMIN" }, { id: "s1", role: "WAITER" }]) {
    await assert.rejects(service(null).overview(actor, { range: "7d", restaurantId: null }), forbidden);
    await assert.rejects(service(null).activity(actor, { kind: null, restaurantId: null, cursor: null }), forbidden);
  }
  await assert.doesNotReject(service(null).overview(admin, { range: "7d", restaurantId: null }));
});

test("visits are compared only when they were counted for the whole earlier period", async () => {
  const recent = await service(new Date("2026-12-28T00:00:00Z")).overview(admin, { range: "7d", restaurantId: null });
  assert.equal(recent.previous.visitors, null);
  assert.equal(recent.previous.orders, 3, "orders have older history");
  assert.equal(recent.countingCoversRange, false);

  const settled = await service(new Date("2026-11-01T00:00:00Z")).overview(admin, { range: "7d", restaurantId: null });
  assert.equal(settled.previous.visitors, 10);
  assert.equal(settled.countingCoversRange, true);
});

test("a restaurant view leaves out the platform's lists, and an unknown one is not found", async () => {
  const view = await service(null).overview(admin, { range: "today", restaurantId: "r1" });
  assert.equal(view.restaurant?.name, "Cafe");
  assert.equal(view.restaurants, null);
  assert.equal(view.accounts, null);
  await assert.rejects(
    service(null).overview(admin, { range: "today", restaurantId: "nope" }),
    (error: unknown) => error instanceof DomainError && error.code === "NOT_FOUND",
  );
});

test("the admin stats routes read only through the guarded service", async () => {
  for (const route of ["analytics", "activity"]) {
    const code = await readFile(`src/app/api/admin/${route}/route.ts`, "utf8");
    assert.match(code, /session\?\.user/u, route);
    assert.doesNotMatch(code, /\bprisma\./u, route);
  }
});
