import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";

import { signTableToken } from "@/lib/table-token";

process.env.NEXTAUTH_SECRET ??= "test-only-secret";

type StoredCall = { id: string; tableId: string; status: string; createdAt: Date; message: string | null };

const calls: StoredCall[] = [];

// The route reads its client from globalThis (see src/lib/db.ts), so an
// in-memory one lets these tests drive the real handler without a database.
(globalThis as Record<string, unknown>).prisma = {
  restaurant: {
    async findUnique({ where, select }: { where: { slug?: string }; select: { tables?: { where: { number: number } } } }) {
      if (!where.slug || !select.tables) return null; // push recipients lookup
      const { number } = select.tables.where;
      return {
        id: "restaurant-1",
        ownerId: "owner-1",
        allowedIp: null,
        tables: [{ id: `table-${number}`, number, label: null, qrVersion: 0 }],
      };
    },
  },
  waiterCall: {
    async findFirst({ where }: { where: { tableId: string; status: string; createdAt: { gte: Date } } }) {
      return calls.find((call) => call.tableId === where.tableId
        && call.status === where.status
        && call.createdAt >= where.createdAt.gte) ?? null;
    },
    async create({ data }: { data: Omit<StoredCall, "status"> }) {
      const call = { ...data, status: "PENDING" };
      calls.push(call);
      return {
        ...call,
        restaurantId: "restaurant-1",
        acknowledgedAt: null,
        resolvedAt: null,
        handledBy: null,
        table: { number: Number(call.tableId.replace("table-", "")), label: null },
      };
    },
  },
  auditEvent: { async create() { return {}; } },
};

async function post(ip: string, tableNumber: number, options: { message?: string; token?: string } = {}) {
  const { POST } = await import("@/app/api/menu/[slug]/call-waiter/route");
  return POST(
    new NextRequest("http://localhost/api/menu/cafe/call-waiter", {
      method: "POST",
      headers: { "x-real-ip": ip, "Content-Type": "application/json" },
      body: JSON.stringify({
        tableNumber,
        tableToken: options.token ?? signTableToken("restaurant-1", tableNumber),
        message: options.message,
      }),
    }),
    { params: Promise.resolve({ slug: "cafe" }) },
  );
}

test("every table on one shared WiFi address can call a waiter", async () => {
  calls.length = 0;
  for (let table = 1; table <= 30; table += 1) {
    assert.equal((await post("10.0.0.1", table, { message: "__wifi_check__" })).status, 200);
    assert.equal((await post("10.0.0.1", table)).status, 201, `table ${table}`);
  }
  assert.equal(calls.length, 30);
});

test("a second call from a waiting table reports the waiter is already called", async () => {
  calls.length = 0;
  assert.equal((await post("10.0.0.2", 1)).status, 201);

  const second = await post("10.0.0.2", 1);
  assert.equal(second.status, 200);
  assert.equal((await second.json()).alreadyCalled, true);
  assert.equal(calls.length, 1);
});

test("one table cannot keep calling, and does not use up another table's calls", async () => {
  calls.length = 0;
  for (let attempt = 1; attempt <= 10; attempt += 1) {
    assert.equal((await post("10.0.0.3", 1)).status, 201, `call ${attempt}`);
    calls.forEach((call) => { call.status = "RESOLVED"; });
  }

  const blocked = await post("10.0.0.3", 1);
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get("Retry-After")) > 0);
  assert.equal(calls.length, 10);

  assert.equal((await post("10.0.0.3", 2)).status, 201);
});

test("a flood of requests from one address is still refused", async () => {
  const statuses = [];
  for (let attempt = 0; attempt < 301; attempt += 1) {
    statuses.push((await post("10.0.0.4", 1, { token: "wrong" })).status);
  }
  assert.equal(statuses[299], 400);
  assert.equal(statuses[300], 429);
});
