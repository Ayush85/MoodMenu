import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";

type Rule = { id: string; restaurantId: string };
type RuleFilter = Partial<Rule>;

let rules: Rule[] = [];

// Prisma ignores undefined filters, so this in-memory client does too.
const matches = (rule: Rule, where: RuleFilter) =>
  (where.id === undefined || rule.id === where.id)
  && (where.restaurantId === undefined || rule.restaurantId === where.restaurantId);

(globalThis as Record<string, unknown>).prisma = {
  restaurant: {
    async findFirst({ where }: { where: { id: string; ownerId: string } }) {
      return where.id === "restaurant-a" && where.ownerId === "owner-a" ? { id: where.id } : null;
    },
  },
  moodRule: {
    async delete({ where }: { where: RuleFilter }) {
      const rule = rules.find((candidate) => matches(candidate, where));
      if (!rule) throw new Error("Record not found");
      rules = rules.filter((candidate) => candidate !== rule);
      return rule;
    },
    async deleteMany({ where }: { where: RuleFilter }) {
      const before = rules.length;
      rules = rules.filter((rule) => !matches(rule, where));
      return { count: before - rules.length };
    },
  },
};

// next-auth cannot run outside a Next.js request, so sign in as owner-a here.
const authPath = require.resolve("@/lib/auth");
require.cache[authPath] = {
  id: authPath,
  filename: authPath,
  loaded: true,
  exports: { auth: async () => ({ user: { id: "owner-a" } }) },
} as NodeJS.Module;

async function remove(body: unknown) {
  const { DELETE } = await import("@/app/api/restaurants/[id]/mood-rules/route");
  return DELETE(
    new NextRequest("http://localhost/api/restaurants/restaurant-a/mood-rules", {
      method: "DELETE",
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: "restaurant-a" }) },
  );
}

test.beforeEach(() => {
  rules = [
    { id: "rule-a1", restaurantId: "restaurant-a" },
    { id: "rule-a2", restaurantId: "restaurant-a" },
    { id: "rule-b", restaurantId: "restaurant-b" },
  ];
});

test("an owner can delete their own mood rule", async () => {
  assert.equal((await remove({ ruleId: "rule-a1" })).status, 200);
  assert.deepEqual(rules.map((rule) => rule.id), ["rule-a2", "rule-b"]);
});

test("an owner cannot delete another restaurant's mood rule", async () => {
  assert.equal((await remove({ ruleId: "rule-b" })).status, 404);
  assert.equal(rules.length, 3);
});

test("a missing or malformed rule id deletes nothing", async () => {
  assert.equal((await remove({})).status, 400);
  assert.equal((await remove({ ruleId: { not: "" } })).status, 400);
  assert.equal(rules.length, 3);
});
