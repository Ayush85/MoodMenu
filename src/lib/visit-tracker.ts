// Browser side of visit counting on the public pages. It must never slow or
// break a menu: it starts after the page is idle, waits for no answer and
// swallows every error.

import type { VisitAction } from "@/modules/visitor-analytics/domain/visit";
import { resolveVisit, type StoredVisit } from "@/modules/visitor-analytics/domain/visit-session";

const PING_MS = 60 * 1000;

interface Page {
  slug: string;
  tableNumber: number | null;
  tableToken: string | null;
}

let page: Page | null = null;
let memory: StoredVisit | null = null;
// Taps made before the tracker starts. Kept few: a preview never starts it.
let early: { action: VisitAction; itemId?: string }[] = [];

function newId(): string {
  // randomUUID is missing on plain http pages and in older browsers.
  const id = globalThis.crypto?.randomUUID?.();
  if (id) return id;
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function readVisit(key: string): StoredVisit | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    return typeof value?.visitorId === "string" && typeof value?.visitId === "string" && typeof value?.activeAt === "number"
      ? value
      : null;
  } catch {
    return memory;
  }
}

function referrerHost(): string | null {
  try {
    return document.referrer ? new URL(document.referrer).hostname : null;
  } catch {
    return null;
  }
}

function send(action?: VisitAction, itemId?: string) {
  if (!page) return;
  try {
    const key = `menuor-visit:${page.slug}`;
    const visit = resolveVisit(readVisit(key), Date.now(), newId);
    memory = visit;
    try {
      localStorage.setItem(key, JSON.stringify(visit));
    } catch {
      // Private mode: the visit lives in memory until the page closes.
    }
    void fetch(`/api/menu/${page.slug}/visit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        visitId: visit.visitId,
        visitorId: visit.visitorId,
        action,
        itemId,
        referrerHost: referrerHost(),
        tableNumber: page.tableNumber,
        tableToken: page.tableToken,
      }),
    }).catch(() => {});
  } catch {
    // Counting is never worth an error on a guest's screen.
  }
}

/** Sends nothing until startVisit() has run, so previews are never counted. */
export function trackVisitAction(action: VisitAction, itemId?: string) {
  if (page) send(action, itemId);
  else if (early.length < 20) early.push({ action, itemId });
}

export function startVisit(next: Page): () => void {
  if (navigator.webdriver) return () => {};
  page = next;
  send();
  for (const tap of early) send(tap.action, tap.itemId);
  early = [];

  // A menu left open on a counter is not a guest: only ping after a touch.
  let touched = false;
  const touch = () => { touched = true; };
  const ping = () => {
    if (!touched) return;
    touched = false;
    send();
  };
  const onVisibility = () => { if (document.visibilityState === "hidden") ping(); };
  const timer = setInterval(() => { if (document.visibilityState === "visible") ping(); }, PING_MS);
  window.addEventListener("pointerdown", touch, { passive: true });
  window.addEventListener("scroll", touch, { passive: true });
  document.addEventListener("visibilitychange", onVisibility);

  return () => {
    page = null;
    clearInterval(timer);
    window.removeEventListener("pointerdown", touch);
    window.removeEventListener("scroll", touch);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}
