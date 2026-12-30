"use client";

import { useState } from "react";
import Link from "next/link";
import type { RestaurantRow } from "@/modules/visitor-analytics/ports/analytics-repository";
import type { Range } from "@/modules/visitor-analytics/domain/period";
import { count, money } from "./format";

const COLUMNS = [
  { key: "visitors", label: "Visitors", format: count },
  { key: "visits", label: "Visits", format: count },
  { key: "orders", label: "Orders", format: count },
  { key: "sales", label: "Sales", format: money },
] as const;

type SortKey = (typeof COLUMNS)[number]["key"];

const FIRST = 8;

export default function RestaurantList({ rows, range }: { rows: RestaurantRow[]; range: Range }) {
  const [sort, setSort] = useState<SortKey>("visitors");
  const [all, setAll] = useState(false);
  const sorted = [...rows].sort((a, b) => b[sort] - a[sort] || b.visits - a.visits || b.orders - a.orders);
  const shown = all ? sorted : sorted.slice(0, FIRST);
  const second = COLUMNS.filter((column) => column.key !== sort);

  return (
    <section className="surface-card overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
        <h2 className="text-sm font-semibold text-gray-900">Restaurants</h2>
        <label className="text-sm text-gray-500 md:hidden">
          <span className="sr-only">Sort by</span>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as SortKey)}
            className="min-h-11 bg-transparent text-right font-medium text-gray-700"
          >
            {COLUMNS.map((column) => <option key={column.key} value={column.key}>{column.label}</option>)}
          </select>
        </label>
      </div>

      {rows.length === 0 && <p className="px-6 py-10 text-center text-sm text-gray-500">No restaurants yet</p>}

      {/* Phone */}
      <ul className="divide-y divide-gray-100 md:hidden">
        {shown.map((row) => (
          <li key={row.id}>
            <Link href={`/admin/restaurants/${row.id}?range=${range}`} className="flex items-center justify-between gap-4 px-4 py-3.5 active:bg-gray-50">
              <span className="min-w-0">
                <span className="block truncate font-medium text-gray-900">{row.name}</span>
                <span className="mt-0.5 block truncate text-xs text-gray-500">
                  {second.map((column) => column.key === "sales" ? money(row.sales) : `${count(row[column.key])} ${column.label.toLowerCase()}`).join(" · ")}
                </span>
              </span>
              <span className="shrink-0 text-lg font-semibold tabular-nums text-gray-900">
                {COLUMNS.find((column) => column.key === sort)!.format(row[sort])}
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {/* Wider screens */}
      {rows.length > 0 && (
        <table className="mt-2 hidden w-full text-sm md:table">
          <thead>
            <tr className="border-b border-gray-100 text-gray-500">
              <th scope="col" className="px-6 py-2 text-left font-medium">Name</th>
              {COLUMNS.map((column) => (
                <th key={column.key} scope="col" className="p-0 text-right font-medium last:pr-3" aria-sort={sort === column.key ? "descending" : undefined}>
                  <button
                    type="button"
                    onClick={() => setSort(column.key)}
                    className={`min-h-11 px-3 ${sort === column.key ? "font-semibold text-gray-900" : "hover:text-gray-900"}`}
                  >
                    {column.label}{sort === column.key && <span aria-hidden="true"> ↓</span>}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {shown.map((row) => (
              <tr key={row.id} className="relative hover:bg-gray-50">
                <td className="px-6 py-3">
                  <Link href={`/admin/restaurants/${row.id}?range=${range}`} className="font-medium text-gray-900 after:absolute after:inset-0">
                    {row.name}
                  </Link>
                  <span className="ml-2 text-gray-500">{row.city}</span>
                </td>
                {COLUMNS.map((column) => (
                  <td key={column.key} className={`px-3 py-3 text-right tabular-nums last:pr-6 ${row[column.key] === 0 ? "text-gray-400" : "text-gray-900"}`}>
                    {column.format(row[column.key])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {sorted.length > FIRST && (
        <button type="button" onClick={() => setAll(!all)} className="min-h-12 w-full border-t border-gray-100 text-sm font-medium text-gray-600 hover:text-gray-900">
          {all ? "Show fewer" : `Show all ${sorted.length}`}
        </button>
      )}
    </section>
  );
}
