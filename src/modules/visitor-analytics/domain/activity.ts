import type { VisitAction, VisitDevice, VisitSource } from "./visit";

export const ACTIVITY_KINDS = ["visit", "order", "call", "menu", "signup"] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

export type ActivityEntry = {
  readonly id: string;
  readonly kind: ActivityKind;
  readonly at: Date;
  readonly restaurant: { readonly id: string; readonly name: string } | null;
  readonly title: string;
  readonly detail: string;
};

export type ActivityCursor = { readonly at: Date; readonly id: string };

export function parseActivityKind(value: unknown): ActivityKind | null {
  return ACTIVITY_KINDS.includes(value as ActivityKind) ? (value as ActivityKind) : null;
}

export function encodeCursor(entry: ActivityCursor): string {
  return `${entry.at.toISOString()}_${entry.id}`;
}

export function parseCursor(value: string | null): ActivityCursor | null {
  const split = value?.indexOf("_") ?? -1;
  if (!value || split < 0) return null;
  const at = new Date(value.slice(0, split));
  return Number.isNaN(at.getTime()) ? null : { at, id: value.slice(split + 1) };
}

function newestFirst(a: ActivityCursor, b: ActivityCursor): number {
  return b.at.getTime() - a.at.getTime() || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
}

/** Merge the newest entries of each kind into one page, after the cursor. */
export function mergeActivity(
  lists: readonly (readonly ActivityEntry[])[],
  cursor: ActivityCursor | null,
  limit: number,
): { entries: ActivityEntry[]; nextCursor: string | null } {
  const sorted = lists
    .flat()
    .filter((entry) => !cursor || newestFirst(cursor, entry) < 0)
    .sort(newestFirst);
  const entries = sorted.slice(0, limit);
  return {
    entries,
    nextCursor: sorted.length > limit ? encodeCursor(entries[entries.length - 1]) : null,
  };
}

const SOURCE_TITLE: Record<VisitSource, string> = {
  TABLE_QR: "Guest at a table",
  DIRECT: "Guest from a direct link",
  SEARCH: "Guest from search",
  SOCIAL: "Guest from social media",
  WEBSITE: "Guest from another site",
};

const DEVICE_LABEL: Record<VisitDevice, string> = {
  PHONE: "Phone",
  TABLET: "Tablet",
  COMPUTER: "Computer",
};

export function describeVisit(visit: {
  source: VisitSource;
  device: VisitDevice;
  tableNumber: number | null;
  isReturning: boolean;
  actions: readonly { type: VisitAction }[];
}): { title: string; detail: string } {
  const count = (type: VisitAction) => visit.actions.filter((action) => action.type === type).length;
  const viewed = count("VIEW_ITEM");
  const parts = [DEVICE_LABEL[visit.device]];
  if (visit.isReturning) parts.push("came back");
  if (viewed) parts.push(`viewed ${viewed} dish${viewed === 1 ? "" : "es"}`);
  if (count("PLACE_ORDER")) parts.push("ordered");
  else if (count("ADD_ITEM")) parts.push("added to order");
  return {
    title: visit.tableNumber === null ? SOURCE_TITLE[visit.source] : `Guest at table ${visit.tableNumber}`,
    detail: parts.join(" · "),
  };
}

const MENU_ACTION_LABEL: Record<string, string> = {
  "menu.category.created": "Category added",
  "menu.category.renamed": "Category renamed",
  "menu.categories.reordered": "Categories reordered",
  "menu.category.deleted": "Category deleted",
  "menu.item.created": "Dish added",
  "menu.item.updated": "Dish edited",
  "menu.item.moved": "Dish moved",
  "menu.items.reordered": "Dishes reordered",
  "menu.item.availability_changed": "Dish availability changed",
  "menu.item.deleted": "Dish deleted",
  "menu.imported": "Menu imported",
};

export function describeMenuAction(action: string): string {
  return MENU_ACTION_LABEL[action] ?? "Menu changed";
}

export function titleCase(value: string): string {
  const words = value.toLowerCase().replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
