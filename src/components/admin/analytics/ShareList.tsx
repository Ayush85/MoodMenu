import { count, share } from "./format";

export interface ShareRow {
  label: string;
  value: number;
}

interface Props {
  title: string;
  rows: ShareRow[];
  /** What 100% stands for. */
  whole: number;
}

export default function ShareList({ title, rows, whole }: Props) {
  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold text-gray-900">{title}</h2>
      <ul className="space-y-3">
        {rows.map((row) => (
          <li key={row.label}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate text-gray-700">{row.label}</span>
              <span className="shrink-0 tabular-nums text-gray-500">
                <b className="font-semibold text-gray-900">{count(row.value)}</b>
                <span className="ml-2 inline-block w-9 text-right">{share(row.value, whole)}%</span>
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-gray-100" aria-hidden="true">
              <div className="h-full rounded-full" style={{ width: `${Math.min(100, share(row.value, whole))}%`, background: "var(--brand)" }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
