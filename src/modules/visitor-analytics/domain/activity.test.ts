import assert from "node:assert/strict";
import test from "node:test";

import { describeVisit, mergeActivity, parseCursor, type ActivityEntry } from "./activity";

const entry = (id: string, minute: number, kind: ActivityEntry["kind"] = "visit"): ActivityEntry => ({
  id, kind, at: new Date(Date.UTC(2026, 11, 30, 8, minute)), restaurant: null, title: "", detail: "",
});

test("paging through merged kinds shows every entry once, newest first", () => {
  const visits = [entry("a", 5), entry("b", 3), entry("c", 3), entry("d", 1)];
  const orders = [entry("e", 4, "order"), entry("f", 3, "order")];
  const seen: string[] = [];
  let cursor: string | null = null;
  do {
    const page = mergeActivity([visits, orders], parseCursor(cursor), 2);
    seen.push(...page.entries.map((item) => item.id));
    cursor = page.nextCursor;
  } while (cursor);
  assert.deepEqual(seen, ["a", "e", "f", "c", "b", "d"]);
});

test("a broken cursor starts from the top", () => {
  assert.equal(parseCursor("nonsense"), null);
  assert.equal(parseCursor("not-a-date_x"), null);
  assert.equal(parseCursor(null), null);
});

test("a visit reads as who came and what they did", () => {
  assert.deepEqual(
    describeVisit({
      source: "TABLE_QR", device: "PHONE", tableNumber: 5, isReturning: true,
      actions: [{ type: "VIEW_ITEM" }, { type: "VIEW_ITEM" }, { type: "ADD_ITEM" }, { type: "PLACE_ORDER" }],
    }),
    { title: "Guest at table 5", detail: "Phone · came back · viewed 2 dishes · ordered" },
  );
  assert.deepEqual(
    describeVisit({ source: "SEARCH", device: "COMPUTER", tableNumber: null, isReturning: false, actions: [] }),
    { title: "Guest from search", detail: "Computer" },
  );
});
