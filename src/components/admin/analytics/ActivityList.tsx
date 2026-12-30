"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, ReceiptText, ScanLine, UserPlus, UtensilsCrossed, type LucideIcon } from "lucide-react";
import type { ActivityKind } from "@/modules/visitor-analytics/domain/activity";
import { clock, relativeDay } from "./format";

interface Entry {
  id: string;
  kind: ActivityKind;
  at: string;
  restaurant: { id: string; name: string } | null;
  title: string;
  detail: string;
}

const KIND: Record<ActivityKind, { label: string; icon: LucideIcon }> = {
  visit: { label: "Visits", icon: ScanLine },
  order: { label: "Orders", icon: ReceiptText },
  call: { label: "Waiter calls", icon: Bell },
  menu: { label: "Menu edits", icon: UtensilsCrossed },
  signup: { label: "Sign-ups", icon: UserPlus },
};

interface Props {
  restaurantId?: string;
  /** Set for a short preview: no filters, no paging. */
  limit?: number;
}

export default function ActivityList({ restaurantId, limit }: Props) {
  const [kind, setKind] = useState<ActivityKind | null>(null);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (after: string | null) => {
    const query = new URLSearchParams();
    if (kind) query.set("kind", kind);
    if (restaurantId) query.set("restaurantId", restaurantId);
    if (limit) query.set("limit", String(limit));
    if (after) query.set("cursor", after);
    const response = await fetch(`/api/admin/activity?${query}`);
    if (!response.ok) throw new Error(String(response.status));
    return (await response.json()) as { entries: Entry[]; nextCursor: string | null };
  }, [kind, restaurantId, limit]);

  useEffect(() => {
    let current = true;
    load(null)
      .then((page) => {
        if (!current) return;
        setEntries(page.entries);
        setCursor(page.nextCursor);
        setFailed(false);
      })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [load]);

  async function more() {
    setBusy(true);
    try {
      const page = await load(cursor);
      setEntries((shown) => [...(shown ?? []), ...page.entries]);
      setCursor(page.nextCursor);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const days: { day: string; entries: Entry[] }[] = [];
  for (const entry of entries ?? []) {
    const day = relativeDay(entry.at);
    if (days.at(-1)?.day === day) days.at(-1)!.entries.push(entry);
    else days.push({ day, entries: [entry] });
  }

  return (
    <div>
      {!limit && (
        <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="group" aria-label="Show">
          {([null, ...Object.keys(KIND)] as (ActivityKind | null)[]).map((value) => (
            <button
              key={value ?? "all"}
              type="button"
              aria-pressed={kind === value}
              onClick={() => { if (value !== kind) { setEntries(null); setKind(value); } }}
              className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium ${
                kind === value ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-600 hover:text-gray-900"
              }`}
            >
              {value ? KIND[value].label : "All"}
            </button>
          ))}
        </div>
      )}

      {failed && <p role="alert" className="py-6 text-center text-sm text-red-700">Couldn’t load activity. Reload to try again.</p>}
      {!failed && entries === null && <div className="h-40 animate-pulse rounded-2xl bg-gray-100" aria-label="Loading" />}
      {entries?.length === 0 && <p className="py-10 text-center text-sm text-gray-500">Nothing yet</p>}

      {days.map(({ day, entries: list }) => (
        <section key={day} className="mb-5 last:mb-0">
          <h3 className="mb-1 text-xs font-medium text-gray-500">{day}</h3>
          <ul className="divide-y divide-gray-100">
            {list.map((entry) => {
              const Icon = KIND[entry.kind].icon;
              return (
                <li key={`${entry.kind}-${entry.id}`} className="flex items-center gap-3 py-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gray-100 text-gray-600" title={KIND[entry.kind].label}>
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="truncate font-medium text-gray-900">{entry.title}</p>
                    <p className="line-clamp-2 text-gray-500">
                      {!restaurantId && entry.restaurant && (
                        <><Link href={`/admin/restaurants/${entry.restaurant.id}`} className="text-gray-700 hover:underline">{entry.restaurant.name}</Link>{entry.detail && " · "}</>
                      )}
                      {entry.detail}
                    </p>
                  </div>
                  <time dateTime={entry.at} className="shrink-0 text-xs tabular-nums text-gray-500">{clock(entry.at)}</time>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {!limit && cursor && (
        <button type="button" onClick={() => void more()} disabled={busy} className="min-h-12 w-full rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:text-gray-900 disabled:opacity-60">
          {busy ? "Loading…" : "Show more"}
        </button>
      )}
    </div>
  );
}
