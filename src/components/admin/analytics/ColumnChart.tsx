"use client";

import { useState } from "react";

export interface Column {
  /** Short text for the axis. */
  label: string;
  /** Full text for the readout and screen readers. */
  name: string;
  value: number;
}

interface Props {
  title: string;
  columns: Column[];
  format: (value: number) => string;
  /** Shown on the right until a column is touched. */
  note?: string;
  height?: string;
}

/** One series, one hue. The value of the touched column shows in the header, so it works by thumb. */
export default function ColumnChart({ title, columns, format, note, height = "h-44" }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...columns.map((column) => column.value), 0);
  const step = Math.max(1, Math.ceil(columns.length / 6));
  const current = active === null ? null : columns[active];

  return (
    <figure>
      <figcaption className="mb-4 flex min-h-6 items-baseline justify-between gap-3">
        <span className="text-sm font-semibold text-gray-900">{title}</span>
        <span className="text-right text-sm text-gray-500" aria-hidden="true">
          {current ? <>{current.name} <b className="ml-1 font-semibold text-gray-900 tabular-nums">{format(current.value)}</b></> : note}
        </span>
      </figcaption>

      <div aria-hidden="true">
        <div className={`relative ${height} border-b border-gray-200`} onPointerLeave={() => setActive(null)}>
          <div className="absolute inset-x-0 top-0 border-t border-dashed border-gray-200">
            <span className="absolute right-0 top-1 bg-white pl-1.5 text-[11px] text-gray-500 tabular-nums">{max > 0 ? format(max) : ""}</span>
          </div>
          <div className="absolute inset-0 flex items-end">
            {columns.map((column, index) => (
              <div
                key={index}
                className="flex h-full flex-1 items-end justify-center px-px"
                onPointerEnter={() => setActive(index)}
                onPointerDown={() => setActive(index)}
              >
                <div
                  className="w-full max-w-10 rounded-t transition-[height,opacity] duration-300"
                  style={{
                    height: max > 0 && column.value > 0 ? `max(3px, ${(column.value / max) * 100}%)` : 0,
                    background: "var(--brand)",
                    opacity: active === null || active === index ? 1 : 0.35,
                  }}
                />
              </div>
            ))}
          </div>
          {max === 0 && (
            <p className="absolute inset-0 grid place-items-center text-sm text-gray-500">Nothing yet</p>
          )}
        </div>
        <div className="mt-2 flex text-[11px] text-gray-500">
          {columns.map((column, index) => (
            <span key={index} className="flex w-0 flex-1 justify-center whitespace-nowrap">
              {index % step === 0 ? column.label : ""}
            </span>
          ))}
        </div>
      </div>

      {/* The wrapper is what gets hidden: a table ignores the 1px height. */}
      <div className="sr-only">
        <table>
          <caption>{title}</caption>
          <tbody>
            {columns.map((column, index) => (
              <tr key={index}><th scope="row">{column.name}</th><td>{format(column.value)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
