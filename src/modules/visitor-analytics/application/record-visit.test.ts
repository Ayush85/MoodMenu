import assert from "node:assert/strict";
import test from "node:test";

import type { VisitRecord, VisitRepository, VisitTarget } from "../ports/visit-repository";
import { parseVisitMessage, RecordVisitService } from "./record-visit";

const VISIT = "11111111-1111-4111-8111-111111111111";
const VISITOR = "22222222-2222-4222-8222-222222222222";
const PHONE = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36";

function setup(target: VisitTarget | null = { restaurantId: "r1", customDomain: null, tableQrVersion: 0 }, accepts = true) {
  const visits: VisitRecord[] = [];
  const actions: { type: string; itemId: string | null }[] = [];
  const repository: VisitRepository = {
    findTarget: async () => target,
    saveVisit: async (visit) => { visits.push(visit); return accepts; },
    saveAction: async (action) => { actions.push(action); },
  };
  const service = new RecordVisitService(repository, { now: () => new Date(0) }, (_id, _table, token) => token === "good");
  const record = (body: Record<string, unknown>, userAgent: string | null = PHONE) =>
    service.record({
      slug: "cafe",
      message: parseVisitMessage({ visitId: VISIT, visitorId: VISITOR, ...body })!,
      userAgent,
      platformHost: "menuor.com",
    });
  return { visits, actions, record };
}

test("a guest with a valid table QR is a table visit", async () => {
  const { visits, record } = setup();
  assert.equal(await record({ tableNumber: 4, tableToken: "good" }), true);
  assert.equal(visits[0].source, "TABLE_QR");
  assert.equal(visits[0].tableNumber, 4);
});

test("a table number typed into the address is not a table visit", async () => {
  const { visits, record } = setup();
  await record({ tableNumber: 4, tableToken: "forged" });
  await record({ tableNumber: 4 });
  assert.deepEqual(visits.map((visit) => [visit.source, visit.tableNumber]), [["DIRECT", null], ["DIRECT", null]]);
});

test("bots and unknown or suspended restaurants are not counted", async () => {
  const bot = setup();
  assert.equal(await bot.record({}, "Googlebot/2.1"), false);
  assert.equal(bot.visits.length, 0);
  const gone = setup(null);
  assert.equal(await gone.record({}), false);
  assert.equal(gone.visits.length, 0);
});

test("an action is saved only when the visit is this visitor's own", async () => {
  const own = setup();
  await own.record({ action: "VIEW_ITEM", itemId: "dish1" });
  assert.equal(own.actions.length, 1);
  const other = setup(undefined, false);
  assert.equal(await other.record({ action: "PLACE_ORDER" }), false);
  assert.equal(other.actions.length, 0);
});

test("messages that aren't from the tracker are refused", () => {
  const ids = { visitId: VISIT, visitorId: VISITOR };
  assert.equal(parseVisitMessage(null), null);
  assert.equal(parseVisitMessage({ visitId: "1", visitorId: VISITOR }), null);
  assert.equal(parseVisitMessage({ ...ids, action: "DROP_TABLE" }), null);
  assert.equal(parseVisitMessage({ ...ids, action: "VIEW_ITEM" }), null, "a dish action needs a dish");
  assert.equal(parseVisitMessage({ ...ids, action: "PLACE_ORDER", itemId: "dish1" }), null);
  const parsed = parseVisitMessage({ ...ids, referrerHost: "<script>", tableNumber: "99999" });
  assert.equal(parsed?.referrerHost, null);
  assert.equal(parsed?.tableNumber, null);
});
