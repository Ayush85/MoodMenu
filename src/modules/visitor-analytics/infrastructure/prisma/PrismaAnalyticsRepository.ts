import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import {
  describeMenuAction,
  describeVisit,
  titleCase,
  type ActivityCursor,
  type ActivityEntry,
  type ActivityKind,
} from "../../domain/activity";
import { fillBuckets, NEPAL_OFFSET_MINUTES, type Period } from "../../domain/period";
import type {
  Accounts,
  AnalyticsRepository,
  Breakdown,
  DishRow,
  RestaurantRow,
  Scope,
  Series,
  TableRow,
  Totals,
} from "../../ports/analytics-repository";

// Counting happens in the database, so the cost follows the indexes and not
// the number of rows sent here. Timestamps are stored in UTC without a zone;
// each bound is cast so that the database's own time zone never shifts it.
const at = (date: Date) => Prisma.sql`${date.toISOString().replace("Z", "")}::timestamp`;

const inScope = (scope: Scope) =>
  scope.restaurantId ? Prisma.sql`AND "restaurantId" = ${scope.restaurantId}` : Prisma.empty;

const between = (column: Prisma.Sql, start: Date, end: Date) =>
  Prisma.sql`${column} >= ${at(start)} AND ${column} <= ${at(end)}`;

const STARTED = Prisma.sql`"startedAt"`;
const CREATED = Prisma.sql`"createdAt"`;

type KeyCount = { key: string; value: number };

function toRecord<K extends string>(rows: KeyCount[]): Partial<Record<K, number>> {
  return Object.fromEntries(rows.map((row) => [row.key, row.value])) as Partial<Record<K, number>>;
}

export class PrismaAnalyticsRepository implements AnalyticsRepository {
  findRestaurant(id: string) {
    return prisma.restaurant.findUnique({
      where: { id },
      select: { id: true, name: true, city: true, slug: true },
    });
  }

  async trackingSince(): Promise<Date | null> {
    const first = await prisma.menuVisit.findFirst({ orderBy: { startedAt: "asc" }, select: { startedAt: true } });
    return first?.startedAt ?? null;
  }

  liveVisits(scope: Scope, since: Date): Promise<number> {
    return prisma.menuVisit.count({
      where: { lastSeenAt: { gte: since }, ...(scope.restaurantId ? { restaurantId: scope.restaurantId } : {}) },
    });
  }

  async totals(scope: Scope, start: Date, end: Date): Promise<Totals> {
    const [[visits], [orders], [calls]] = await Promise.all([
      prisma.$queryRaw<Pick<Totals, "visitors" | "returningVisitors" | "visits">[]>`
        SELECT count(*)::int AS "visits",
               count(DISTINCT "visitorId")::int AS "visitors",
               count(DISTINCT "visitorId") FILTER (WHERE "isReturning")::int AS "returningVisitors"
        FROM "MenuVisit" WHERE ${between(STARTED, start, end)} ${inScope(scope)}`,
      prisma.$queryRaw<Pick<Totals, "orders" | "guestOrders" | "sales">[]>`
        SELECT count(*) FILTER (WHERE "status" <> 'CANCELED')::int AS "orders",
               count(*) FILTER (WHERE "status" <> 'CANCELED' AND "customerRequestId" IS NOT NULL)::int AS "guestOrders",
               COALESCE(sum("total") FILTER (WHERE "status" = 'PAID'), 0)::float AS "sales"
        FROM "OrderTicket" WHERE ${between(CREATED, start, end)} ${inScope(scope)}`,
      prisma.$queryRaw<Pick<Totals, "calls">[]>`
        SELECT count(*)::int AS "calls"
        FROM "WaiterCall" WHERE ${between(CREATED, start, end)} ${inScope(scope)}`,
    ]);
    return { ...visits, ...orders, ...calls };
  }

  async series(scope: Scope, period: Period): Promise<Series> {
    const bucket = (column: Prisma.Sql) =>
      Prisma.sql`floor(extract(epoch FROM (${column} - ${at(period.start)})) / ${period.bucketSeconds}::int)::int`;
    const [visits, orders] = await Promise.all([
      prisma.$queryRaw<{ bucket: number; visits: number; visitors: number }[]>`
        SELECT ${bucket(STARTED)} AS "bucket",
               count(*)::int AS "visits",
               count(DISTINCT "visitorId")::int AS "visitors"
        FROM "MenuVisit" WHERE ${between(STARTED, period.start, period.end)} ${inScope(scope)}
        GROUP BY 1`,
      prisma.$queryRaw<{ bucket: number; orders: number; sales: number }[]>`
        SELECT ${bucket(CREATED)} AS "bucket",
               count(*) FILTER (WHERE "status" <> 'CANCELED')::int AS "orders",
               COALESCE(sum("total") FILTER (WHERE "status" = 'PAID'), 0)::float AS "sales"
        FROM "OrderTicket" WHERE ${between(CREATED, period.start, period.end)} ${inScope(scope)}
        GROUP BY 1`,
    ]);
    const fill = <T extends { bucket: number }>(rows: T[], pick: (row: T) => number) =>
      fillBuckets(rows.map((row) => ({ bucket: row.bucket, value: pick(row) })), period.bucketCount);
    return {
      visitors: fill(visits, (row) => row.visitors),
      visits: fill(visits, (row) => row.visits),
      orders: fill(orders, (row) => row.orders),
      sales: fill(orders, (row) => row.sales),
    };
  }

  async breakdown(scope: Scope, start: Date, end: Date): Promise<Breakdown> {
    const where = Prisma.sql`${between(STARTED, start, end)} ${inScope(scope)}`;
    const [sources, devices, actions, hours, [stay]] = await Promise.all([
      prisma.$queryRaw<KeyCount[]>`
        SELECT "source"::text AS "key", count(*)::int AS "value" FROM "MenuVisit" WHERE ${where} GROUP BY 1`,
      prisma.$queryRaw<KeyCount[]>`
        SELECT "device"::text AS "key", count(*)::int AS "value" FROM "MenuVisit" WHERE ${where} GROUP BY 1`,
      prisma.$queryRaw<KeyCount[]>`
        SELECT "type"::text AS "key", count(DISTINCT "visitId")::int AS "value"
        FROM "MenuVisitAction"
        WHERE "visitId" IN (SELECT "id" FROM "MenuVisit" WHERE ${where})
        GROUP BY 1`,
      prisma.$queryRaw<{ bucket: number; value: number }[]>`
        SELECT extract(hour FROM "startedAt" + make_interval(mins => ${NEPAL_OFFSET_MINUTES}::int))::int AS "bucket",
               count(*)::int AS "value"
        FROM "MenuVisit" WHERE ${where} GROUP BY 1`,
      prisma.$queryRaw<{ seconds: number }[]>`
        SELECT COALESCE(percentile_cont(0.5) WITHIN GROUP (
          ORDER BY extract(epoch FROM "lastSeenAt" - "startedAt")
        ), 0)::float AS "seconds"
        FROM "MenuVisit" WHERE ${where}`,
    ]);
    return {
      sources: toRecord(sources),
      devices: toRecord(devices),
      actions: toRecord(actions),
      hours: fillBuckets(hours, 24),
      typicalStay: Math.round(stay.seconds),
    };
  }

  restaurants(start: Date, end: Date): Promise<RestaurantRow[]> {
    return prisma.$queryRaw<RestaurantRow[]>`
      SELECT r."id", r."name", r."city",
             COALESCE(v."visitors", 0) AS "visitors",
             COALESCE(v."visits", 0) AS "visits",
             COALESCE(o."orders", 0) AS "orders",
             COALESCE(o."sales", 0) AS "sales"
      FROM "Restaurant" r
      LEFT JOIN (
        SELECT "restaurantId", count(*)::int AS "visits", count(DISTINCT "visitorId")::int AS "visitors"
        FROM "MenuVisit" WHERE ${between(STARTED, start, end)} GROUP BY 1
      ) v ON v."restaurantId" = r."id"
      LEFT JOIN (
        SELECT "restaurantId",
               count(*) FILTER (WHERE "status" <> 'CANCELED')::int AS "orders",
               COALESCE(sum("total") FILTER (WHERE "status" = 'PAID'), 0)::float AS "sales"
        FROM "OrderTicket" WHERE ${between(CREATED, start, end)} GROUP BY 1
      ) o ON o."restaurantId" = r."id"
      ORDER BY 4 DESC, 6 DESC, r."name"`;
  }

  topDishes(restaurantId: string, start: Date, end: Date): Promise<DishRow[]> {
    return prisma.$queryRaw<DishRow[]>`
      SELECT i."name",
             count(*) FILTER (WHERE a."type" = 'VIEW_ITEM')::int AS "views",
             count(*) FILTER (WHERE a."type" = 'ADD_ITEM')::int AS "adds"
      FROM "MenuVisitAction" a JOIN "MenuItem" i ON i."id" = a."itemId"
      WHERE a."restaurantId" = ${restaurantId}
        AND a."createdAt" >= ${at(start)} AND a."createdAt" <= ${at(end)}
      GROUP BY i."id", i."name"
      ORDER BY 2 DESC, 3 DESC, 1 LIMIT 8`;
  }

  tables(restaurantId: string, start: Date, end: Date): Promise<TableRow[]> {
    return prisma.$queryRaw<TableRow[]>`
      SELECT t."number", COALESCE(v."visits", 0) AS "visits", COALESCE(o."orders", 0) AS "orders"
      FROM "RestaurantTable" t
      LEFT JOIN (
        SELECT "tableNumber", count(*)::int AS "visits" FROM "MenuVisit"
        WHERE "restaurantId" = ${restaurantId} AND ${between(STARTED, start, end)} GROUP BY 1
      ) v ON v."tableNumber" = t."number"
      LEFT JOIN (
        SELECT "tableId", count(*)::int AS "orders" FROM "OrderTicket"
        WHERE "restaurantId" = ${restaurantId} AND ${between(CREATED, start, end)} AND "status" <> 'CANCELED'
        GROUP BY 1
      ) o ON o."tableId" = t."id"
      WHERE t."restaurantId" = ${restaurantId} AND (v."visits" > 0 OR o."orders" > 0)
      ORDER BY 2 DESC, 3 DESC, 1 LIMIT 8`;
  }

  async accounts(onlineSince: Date): Promise<Accounts> {
    const [restaurants, owners, superAdmins, staff, dishes, categories, onlineNow] = await Promise.all([
      prisma.restaurant.count(),
      prisma.user.count({ where: { role: "ADMIN" } }),
      prisma.user.count({ where: { role: "SUPER_ADMIN" } }),
      prisma.restaurantStaff.count(),
      prisma.menuItem.count(),
      prisma.category.count(),
      prisma.user.count({ where: { lastActiveAt: { gt: onlineSince } } }),
    ]);
    return { restaurants, owners, superAdmins, staff, dishes, categories, onlineNow };
  }

  activity(kind: ActivityKind, scope: Scope, before: ActivityCursor | null, take: number): Promise<ActivityEntry[]> {
    const restaurantId = scope.restaurantId ?? undefined;
    const createdAt = before ? { lte: before.at } : undefined;
    const readers: Record<ActivityKind, () => Promise<ActivityEntry[]>> = {
      visit: () => this.visitActivity(restaurantId, before, take),
      order: () => this.orderActivity(restaurantId, createdAt, take),
      call: () => this.callActivity(restaurantId, createdAt, take),
      menu: () => this.menuActivity(restaurantId, createdAt, take),
      signup: () => this.signupActivity(restaurantId, createdAt, take),
    };
    return readers[kind]();
  }

  private async visitActivity(restaurantId: string | undefined, before: ActivityCursor | null, take: number) {
    const rows = await prisma.menuVisit.findMany({
      where: { restaurantId, startedAt: before ? { lte: before.at } : undefined },
      orderBy: { startedAt: "desc" },
      take,
      select: {
        id: true, startedAt: true, source: true, device: true, tableNumber: true, isReturning: true,
        restaurant: { select: { id: true, name: true } },
        actions: { select: { type: true } },
      },
    });
    return rows.map((row): ActivityEntry => ({
      id: row.id, kind: "visit", at: row.startedAt, restaurant: row.restaurant, ...describeVisit(row),
    }));
  }

  private async orderActivity(restaurantId: string | undefined, createdAt: Prisma.DateTimeFilter | undefined, take: number) {
    const rows = await prisma.orderTicket.findMany({
      where: { restaurantId, createdAt },
      orderBy: { createdAt: "desc" },
      take,
      select: {
        id: true, createdAt: true, status: true, total: true, customerRequestId: true,
        restaurant: { select: { id: true, name: true } },
        table: { select: { number: true } },
      },
    });
    return rows.map((row): ActivityEntry => ({
      id: row.id,
      kind: "order",
      at: row.createdAt,
      restaurant: row.restaurant,
      title: `Order at table ${row.table.number}`,
      detail: [formatPrice(row.total), titleCase(row.status), row.customerRequestId ? "by guest" : "by staff"].join(" · "),
    }));
  }

  private async callActivity(restaurantId: string | undefined, createdAt: Prisma.DateTimeFilter | undefined, take: number) {
    const rows = await prisma.waiterCall.findMany({
      where: { restaurantId, createdAt },
      orderBy: { createdAt: "desc" },
      take,
      select: {
        id: true, createdAt: true, status: true,
        restaurant: { select: { id: true, name: true } },
        table: { select: { number: true } },
      },
    });
    return rows.map((row): ActivityEntry => ({
      id: row.id,
      kind: "call",
      at: row.createdAt,
      restaurant: row.restaurant,
      title: `Waiter called at table ${row.table.number}`,
      detail: titleCase(row.status),
    }));
  }

  private async menuActivity(restaurantId: string | undefined, occurredAt: Prisma.DateTimeFilter | undefined, take: number) {
    const events = await prisma.auditEvent.findMany({
      where: { restaurantId, occurredAt, action: { startsWith: "menu." } },
      orderBy: { occurredAt: "desc" },
      take,
      select: { id: true, occurredAt: true, action: true, entityType: true, entityId: true, restaurantId: true },
    });
    // Audit events hold bare ids. Names are looked up, and left out where the
    // dish or restaurant has been deleted since.
    const ids = (type: string) => events.flatMap((event) => (event.entityType === type && event.entityId ? [event.entityId] : []));
    const [items, categories, restaurants] = await Promise.all([
      prisma.menuItem.findMany({ where: { id: { in: ids("MenuItem") } }, select: { id: true, name: true } }),
      prisma.category.findMany({ where: { id: { in: ids("MenuCategory") } }, select: { id: true, name: true } }),
      prisma.restaurant.findMany({
        where: { id: { in: events.flatMap((event) => event.restaurantId ?? []) } },
        select: { id: true, name: true },
      }),
    ]);
    const names = new Map([...items, ...categories].map((row) => [row.id, row.name]));
    const places = new Map(restaurants.map((row) => [row.id, row]));
    return events.map((event): ActivityEntry => ({
      id: event.id,
      kind: "menu",
      at: event.occurredAt,
      restaurant: places.get(event.restaurantId ?? "") ?? null,
      title: describeMenuAction(event.action),
      detail: names.get(event.entityId ?? "") ?? "",
    }));
  }

  private async signupActivity(restaurantId: string | undefined, createdAt: Prisma.DateTimeFilter | undefined, take: number) {
    const page = { orderBy: { createdAt: "desc" as const }, take };
    const [users, restaurants, staff] = await Promise.all([
      restaurantId ? [] : prisma.user.findMany({
        ...page, where: { createdAt }, select: { id: true, createdAt: true, name: true, email: true, role: true },
      }),
      prisma.restaurant.findMany({
        ...page, where: { id: restaurantId, createdAt }, select: { id: true, createdAt: true, name: true, city: true },
      }),
      prisma.restaurantStaff.findMany({
        ...page,
        where: { restaurantId, createdAt },
        select: { id: true, createdAt: true, name: true, role: true, restaurant: { select: { id: true, name: true } } },
      }),
    ]);
    return [
      ...users.map((row): ActivityEntry => ({
        id: row.id, kind: "signup", at: row.createdAt, restaurant: null,
        title: `${row.role === "ADMIN" ? "Owner" : titleCase(row.role)} joined`,
        detail: `${row.name} · ${row.email}`,
      })),
      ...restaurants.map((row): ActivityEntry => ({
        id: row.id, kind: "signup", at: row.createdAt, restaurant: { id: row.id, name: row.name },
        title: "Restaurant added", detail: row.city,
      })),
      ...staff.map((row): ActivityEntry => ({
        id: row.id, kind: "signup", at: row.createdAt, restaurant: row.restaurant,
        title: `${titleCase(row.role)} added`, detail: row.name,
      })),
    ];
  }
}
