import assert from "node:assert/strict";
import test from "node:test";
import { readWaiterCallResult } from "./waiter-call-result";

test("a created call is sent", async () => {
  assert.deepEqual(await readWaiterCallResult(Response.json({ id: "call-1" }, { status: 201 })), { status: "sent" });
});

test("a table that is already waiting is told so", async () => {
  assert.deepEqual(
    await readWaiterCallResult(Response.json({ alreadyCalled: true })),
    { status: "already-called" },
  );
});

test("a rate-limited call is a failure, never sent", async () => {
  assert.deepEqual(
    await readWaiterCallResult(Response.json({ error: "Please ask a staff member." }, { status: 429 })),
    { status: "failed", message: "Please ask a staff member." },
  );
});

test("a call from outside the restaurant WiFi asks for WiFi", async () => {
  assert.deepEqual(await readWaiterCallResult(Response.json({}, { status: 403 })), { status: "wifi-required" });
});

test("server errors get a plain message instead of internals", async () => {
  const expected = { status: "failed", message: "Your call didn't go through. Please try again." };
  assert.deepEqual(await readWaiterCallResult(Response.json({ error: "Internal server error" }, { status: 500 })), expected);
  assert.deepEqual(await readWaiterCallResult(new Response("<html>", { status: 502 })), expected);
});
