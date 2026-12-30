import assert from "node:assert/strict";
import test from "node:test";

import { classifyDevice, classifySource, isBot } from "./visit";
import { resolveVisit, VISIT_GAP_MS } from "./visit-session";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36";
const ANDROID_TABLET = "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36";
const LAPTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36";
const FACEBOOK_APP = `${ANDROID} [FB_IAB/FB4A;FBAV/490.0.0.0;]`;

test("bots and link previews are not guests", () => {
  for (const agent of [
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "facebookexternalhit/1.1",
    "Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/143.0.0.0 Safari/537.36",
    "curl/8.5.0",
    "",
    null,
  ]) assert.equal(isBot(agent), true, String(agent));
  for (const agent of [IPHONE, ANDROID, ANDROID_TABLET, LAPTOP, FACEBOOK_APP]) assert.equal(isBot(agent), false, agent);
});

test("devices are phone, tablet or computer", () => {
  assert.equal(classifyDevice(IPHONE), "PHONE");
  assert.equal(classifyDevice(ANDROID), "PHONE");
  assert.equal(classifyDevice(ANDROID_TABLET), "TABLET");
  assert.equal(classifyDevice(LAPTOP), "COMPUTER");
});

test("a visit's source comes from the table QR first, then the referrer, then the app", () => {
  const source = (referrerHost: string | null, atTable = false, userAgent = IPHONE) =>
    classifySource({ atTable, referrerHost, ownHosts: ["menuor.com", "cafe.example"], userAgent });

  assert.equal(source("www.google.com", true), "TABLE_QR");
  assert.equal(source("www.google.com.np"), "SEARCH");
  assert.equal(source("l.instagram.com"), "SOCIAL");
  assert.equal(source("t.co"), "SOCIAL");
  assert.equal(source(null, false, FACEBOOK_APP), "SOCIAL");
  assert.equal(source("foodblog.example"), "WEBSITE");
  assert.equal(source("notx.com"), "WEBSITE");
  assert.equal(source("www.menuor.com"), "DIRECT");
  assert.equal(source("cafe.example"), "DIRECT");
  assert.equal(source(null), "DIRECT");
});

test("a visit goes on until the guest has been away for 30 minutes", () => {
  let next = 0;
  const id = () => `id-${++next}`;
  const first = resolveVisit(null, 1000, id);
  const soon = resolveVisit(first, 1000 + VISIT_GAP_MS - 1, id);
  assert.equal(soon.visitId, first.visitId);
  const later = resolveVisit(soon, soon.activeAt + VISIT_GAP_MS, id);
  assert.notEqual(later.visitId, first.visitId);
  assert.equal(later.visitorId, first.visitorId);
});
