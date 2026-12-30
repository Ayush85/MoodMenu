"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";
import type { AdminOverview } from "@/modules/visitor-analytics/application/admin-analytics";
import { RANGES, type Range } from "@/modules/visitor-analytics/domain/period";
import ActivityList from "./ActivityList";
import ColumnChart from "./ColumnChart";
import RestaurantList from "./RestaurantList";
import ShareList from "./ShareList";
import { bucketLabel, change, count, dayLabel, hourLabel, money, PREVIOUS_LABEL, RANGE_LABEL, share, stay } from "./format";

const METRICS = [
  { key: "visitors", label: "Visitors", format: count },
  { key: "visits", label: "Visits", format: count },
  { key: "orders", label: "Orders", format: count },
  { key: "sales", label: "Sales", format: money },
] as const;

type Metric = (typeof METRICS)[number]["key"];

const UNIT = { hour: "by hour", day: "by day", week: "by week" };

function Change({ value, label }: { value: number | null; label: string }) {
  if (value === null) return <span className="mt-1 block h-4" />;
  const tone = value > 0 ? "text-emerald-700" : value < 0 ? "text-red-700" : "text-gray-500";
  return (
    <span className={`mt-1 block text-xs font-medium tabular-nums ${tone}`}>
      <span aria-hidden="true">{value > 0 ? "▲" : value < 0 ? "▼" : "="} {Math.abs(value)}%</span>
      <span className="sr-only">{value > 0 ? "up" : value < 0 ? "down" : "no change,"} {Math.abs(value)}% {label}</span>
    </span>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd className="mt-0.5 font-semibold tabular-nums text-gray-900">{value}</dd>
    </div>
  );
}

interface Props {
  initialRange: Range;
  restaurantId?: string;
}

/** The whole platform, or one restaurant when restaurantId is set. */
export default function AnalyticsView({ initialRange, restaurantId }: Props) {
  const [range, setRange] = useState(initialRange);
  const [metric, setMetric] = useState<Metric>("visitors");
  const [data, setData] = useState<AdminOverview | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    const query = new URLSearchParams({ range });
    if (restaurantId) query.set("restaurantId", restaurantId);
    fetch(`/api/admin/analytics?${query}`)
      .then(async (response) => {
        if (response.status === 404) throw new Error("This restaurant no longer exists.");
        if (!response.ok) throw new Error("Couldn’t load the stats. Reload to try again.");
        return (await response.json()) as AdminOverview;
      })
      .then((next) => { if (current) { setData(next); setProblem(null); } })
      .catch((error: Error) => { if (current) setProblem(error.message); });
    return () => { current = false; };
  }, [range, restaurantId]);

  function pickRange(next: Range) {
    setRange(next);
    window.history.replaceState(null, "", `?range=${next}`);
  }

  const chosen = METRICS.find((item) => item.key === metric)!;
  const stale = data !== null && data.range !== range;
  const compared = data !== null && METRICS.some((item) => change(data.totals[item.key], data.previous[item.key]) !== null);
  const newVisitors = data ? data.totals.visitors - data.totals.returningVisitors : 0;

  return (
    <div className="page-shell">
      {restaurantId && (
        <Link href="/admin" className="mb-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All restaurants
        </Link>
      )}

      <header className="mb-5 flex flex-col gap-4 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="page-title truncate">{restaurantId ? data?.restaurant?.name ?? "…" : "Overview"}</h1>
          <p className="mt-1 flex min-h-5 items-center gap-2 text-sm text-gray-500">
            {data && (
              <>
                <span className={`h-2 w-2 rounded-full ${data.liveVisits > 0 ? "bg-emerald-600" : "bg-gray-300"}`} aria-hidden="true" />
                {data.liveVisits === 1 ? "1 guest" : `${count(data.liveVisits)} guests`} browsing now
                {data.restaurant && (
                  <Link href={`/menu/${data.restaurant.slug}`} target="_blank" className="ml-1 inline-flex items-center gap-1 font-medium text-gray-700 hover:text-gray-900">
                    Menu <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}
              </>
            )}
          </p>
        </div>
        <div className="grid grid-cols-4 rounded-xl bg-gray-200/70 p-1" role="group" aria-label="Period">
          {RANGES.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={range === value}
              onClick={() => pickRange(value)}
              className={`min-h-10 whitespace-nowrap rounded-lg px-3 text-sm font-medium ${range === value ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900"}`}
            >
              {RANGE_LABEL[value]}
            </button>
          ))}
        </div>
      </header>

      {problem && <p role="alert" className="surface-card p-10 text-center text-sm text-red-700">{problem}</p>}
      {!problem && !data && <div className="h-96 animate-pulse rounded-2xl bg-gray-200/60" aria-label="Loading" />}

      {!problem && data && (
        <div className={`space-y-4 transition-opacity sm:space-y-5 ${stale ? "opacity-50" : ""}`} aria-busy={stale}>
          <section className="surface-card overflow-hidden">
            <div className="grid grid-cols-2 border-b border-gray-100 lg:grid-cols-4" role="group" aria-label="Chart">
              {METRICS.map((item, index) => (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={metric === item.key}
                  onClick={() => setMetric(item.key)}
                  className={`relative px-4 py-4 text-left sm:px-6 ${index % 2 ? "border-l border-gray-100" : ""} ${index > 1 ? "border-t border-gray-100 lg:border-t-0" : ""} ${index === 2 ? "lg:border-l" : ""} ${metric === item.key ? "" : "hover:bg-gray-50"}`}
                >
                  {metric === item.key && <span className="absolute inset-x-0 bottom-0 h-0.5" style={{ background: "var(--brand)" }} aria-hidden="true" />}
                  <span className={`text-sm ${metric === item.key ? "font-semibold text-gray-900" : "text-gray-500"}`}>{item.label}</span>
                  <span className="mt-1 block text-xl font-semibold tabular-nums text-gray-900 sm:text-3xl lg:text-2xl xl:text-3xl">{item.format(data.totals[item.key])}</span>
                  <Change value={change(data.totals[item.key], data.previous[item.key])} label={PREVIOUS_LABEL[data.range]} />
                </button>
              ))}
            </div>
            <div className="p-4 sm:p-6">
              <ColumnChart
                title={`${chosen.label} ${UNIT[data.unit]}`}
                note={compared ? `Change ${PREVIOUS_LABEL[data.range]}` : undefined}
                format={chosen.format}
                columns={data.buckets.map((start, index) => ({
                  label: bucketLabel(start, data.unit),
                  name: bucketLabel(start, data.unit, true),
                  value: data.series[metric][index],
                }))}
              />
              {!data.countingCoversRange && (
                <p className="mt-4 text-xs text-gray-500">
                  {data.countingSince ? `Visits are counted from ${dayLabel(data.countingSince)}.` : "Visits show here from the first guest onward."}
                </p>
              )}
            </div>
            <dl className="grid grid-cols-2 gap-4 border-t border-gray-100 px-4 py-4 text-sm sm:grid-cols-4 sm:px-6">
              <Fact label="Came back" value={`${share(data.totals.returningVisitors, data.totals.visitors)}%`} />
              <Fact label="Typical stay" value={stay(data.typicalStay)} />
              <Fact label="Orders by guests" value={count(data.totals.guestOrders)} />
              <Fact label="Waiter calls" value={count(data.totals.calls)} />
            </dl>
          </section>

          <section className="surface-card grid grid-cols-1 gap-8 p-4 sm:grid-cols-2 sm:p-6 xl:grid-cols-4">
            <ShareList
              title="How they came"
              whole={data.totals.visits}
              rows={[
                { label: "Table QR", value: data.sources.TABLE_QR ?? 0 },
                { label: "Direct link", value: data.sources.DIRECT ?? 0 },
                { label: "Search", value: data.sources.SEARCH ?? 0 },
                { label: "Social media", value: data.sources.SOCIAL ?? 0 },
                { label: "Other sites", value: data.sources.WEBSITE ?? 0 },
              ]}
            />
            <ShareList
              title="What they did"
              whole={data.totals.visits}
              rows={[
                { label: "Viewed a dish", value: data.actions.VIEW_ITEM ?? 0 },
                { label: "Added to order", value: data.actions.ADD_ITEM ?? 0 },
                { label: "Ordered", value: data.actions.PLACE_ORDER ?? 0 },
                { label: "Called a waiter", value: data.actions.CALL_WAITER ?? 0 },
                { label: "Opened WiFi", value: data.actions.VIEW_WIFI ?? 0 },
              ]}
            />
            <ShareList
              title="New or returning"
              whole={data.totals.visitors}
              rows={[
                { label: "New", value: newVisitors },
                { label: "Returning", value: data.totals.returningVisitors },
              ]}
            />
            <ShareList
              title="Device"
              whole={data.totals.visits}
              rows={[
                { label: "Phone", value: data.devices.PHONE ?? 0 },
                { label: "Tablet", value: data.devices.TABLET ?? 0 },
                { label: "Computer", value: data.devices.COMPUTER ?? 0 },
              ]}
            />
          </section>

          {data.restaurants && <RestaurantList rows={data.restaurants} range={data.range} />}

          {data.dishes && data.tables && (
            <section className="surface-card grid grid-cols-1 gap-8 p-4 sm:p-6 md:grid-cols-2">
              <Ranking title="Most viewed dishes" head={["Dish", "Views", "Added"]} rows={data.dishes.map((dish) => [dish.name, dish.views, dish.adds])} />
              <Ranking title="Busiest tables" head={["Table", "Visits", "Orders"]} rows={data.tables.map((table) => [`Table ${table.number}`, table.visits, table.orders])} />
            </section>
          )}

          <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-2">
            <section className="surface-card p-4 sm:p-6">
              <ColumnChart
                title="Busiest hours"
                format={(value) => `${count(value)} visits`}
                height="h-56 lg:h-80"
                columns={data.hours.map((value, hour) => ({ label: hourLabel(hour), name: hourLabel(hour), value }))}
              />
            </section>
            <section className="surface-card p-4 sm:p-6">
              <div className="mb-3 flex h-6 items-center justify-between">
                <h2 className="text-sm font-semibold text-gray-900">Latest activity</h2>
                <Link href={restaurantId ? `/admin/activity?restaurant=${restaurantId}` : "/admin/activity"} className="inline-flex min-h-11 items-center text-sm font-medium text-gray-600 hover:text-gray-900">
                  See all
                </Link>
              </div>
              <ActivityList restaurantId={restaurantId} limit={5} />
            </section>
          </div>

          {data.accounts && (
            <dl className="surface-card grid grid-cols-3 gap-4 px-4 py-4 text-sm sm:px-6 lg:grid-cols-6">
              <Fact label="Restaurants" value={count(data.accounts.restaurants)} />
              <Fact label="Owners" value={count(data.accounts.owners)} />
              <Fact label="Staff" value={count(data.accounts.staff)} />
              <Fact label="Dishes" value={count(data.accounts.dishes)} />
              <Fact label="Categories" value={count(data.accounts.categories)} />
              <Fact label="Owners online" value={count(data.accounts.onlineNow)} />
            </dl>
          )}
        </div>
      )}
    </div>
  );
}

function Ranking({ title, head, rows }: { title: string; head: [string, string, string]; rows: [string, number, number][] }) {
  return (
    <div>
      <h2 className="mb-2 text-sm font-semibold text-gray-900">{title}</h2>
      {rows.length === 0 ? <p className="py-6 text-sm text-gray-500">Nothing yet</p> : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-gray-500">
              {head.map((label, index) => (
                <th key={label} scope="col" className={`py-2 font-medium ${index ? "w-16 text-right" : "text-left"}`}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map(([name, first, second], index) => (
              <tr key={index}>
                <td className="py-2.5 pr-3 text-gray-900">{name}</td>
                <td className="py-2.5 text-right font-semibold tabular-nums text-gray-900">{count(first)}</td>
                <td className="py-2.5 text-right tabular-nums text-gray-600">{count(second)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
