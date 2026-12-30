import assert from "node:assert/strict";
import { test } from "node:test";
import { allowedNextStatuses, canAdvanceOrder } from "@/modules/ordering/domain/order-status";
import { getAvailableOrderStatuses, getNextSuggestedStatus } from "./permissions";
import type { OrderStatus } from "./types";

const actors = [
  ["USER", undefined, "OWNER"],
  ["STAFF", "WAITER", "WAITER"],
  ["STAFF", "COOK", "KITCHEN"],
  ["STAFF", "CHEF", "KITCHEN"],
] as const;
const statuses: OrderStatus[] = ["NEW", "PREPARING", "SERVED", "PAID", "CANCELED"];

test("every button offered is a change the server accepts", () => {
  for (const [actorType, staffRole, capability] of actors) {
    for (const current of statuses) {
      const accepted = allowedNextStatuses[current].filter((next) => canAdvanceOrder(capability, next));
      const label = `${capability} on ${current}`;
      assert.deepEqual(getAvailableOrderStatuses(actorType, staffRole, current), accepted, label);

      const suggested = getNextSuggestedStatus(actorType, staffRole, current);
      if (suggested) assert.ok(accepted.includes(suggested), `${label} suggests ${suggested}`);
    }
  }
});

test("waiters can serve or cancel a new order, but not prepare it", () => {
  assert.deepEqual(getAvailableOrderStatuses("STAFF", "WAITER", "NEW"), ["SERVED", "CANCELED"]);
});

test("unknown actors get no buttons", () => {
  assert.deepEqual(getAvailableOrderStatuses(undefined, undefined, "NEW"), []);
  assert.deepEqual(getAvailableOrderStatuses("STAFF", undefined, "NEW"), []);
});

test("suggested status follows each role's existing workflow", () => {
  assert.equal(getNextSuggestedStatus("USER", undefined, "NEW"), "PREPARING");
  assert.equal(getNextSuggestedStatus("STAFF", "WAITER", "NEW"), "SERVED");
  assert.equal(getNextSuggestedStatus("STAFF", "WAITER", "PREPARING"), "SERVED");
  assert.equal(getNextSuggestedStatus("STAFF", "COOK", "SERVED"), null);
});
