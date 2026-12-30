export const VISIT_ACTIONS = ["VIEW_ITEM", "ADD_ITEM", "PLACE_ORDER", "CALL_WAITER", "VIEW_WIFI"] as const;
export type VisitAction = (typeof VISIT_ACTIONS)[number];

export const VISIT_SOURCES = ["TABLE_QR", "DIRECT", "SEARCH", "SOCIAL", "WEBSITE"] as const;
export type VisitSource = (typeof VISIT_SOURCES)[number];

export const VISIT_DEVICES = ["PHONE", "TABLET", "COMPUTER"] as const;
export type VisitDevice = (typeof VISIT_DEVICES)[number];

const ITEM_ACTIONS: readonly VisitAction[] = ["VIEW_ITEM", "ADD_ITEM"];

export function isItemAction(action: VisitAction): boolean {
  return ITEM_ACTIONS.includes(action);
}

const BOT = /bot\b|bot\/|crawl|spider|slurp|headless|lighthouse|pagespeed|facebookexternalhit|embedly|preview|monitor|uptime|curl|wget|python|axios|node-fetch|okhttp|scrapy/iu;

/** A missing user agent is treated as a bot: every real browser sends one. */
export function isBot(userAgent: string | null | undefined): boolean {
  return !userAgent || BOT.test(userAgent);
}

export function classifyDevice(userAgent: string): VisitDevice {
  if (/ipad|tablet|kindle|silk/iu.test(userAgent)) return "TABLET";
  if (/android/iu.test(userAgent)) return /mobile/iu.test(userAgent) ? "PHONE" : "TABLET";
  if (/mobi|iphone|ipod/iu.test(userAgent)) return "PHONE";
  return "COMPUTER";
}

const SEARCH_HOST = /(^|\.)(google|bing|duckduckgo|yahoo|ecosia|yandex|baidu|brave)\./u;
const SOCIAL_HOST = /(^|\.)(facebook|instagram|tiktok|twitter|x|threads|linkedin|pinterest|reddit|youtube|whatsapp|messenger|telegram|viber)\.(com|net|org)$|^(t\.co|t\.me|fb\.me|wa\.me|lnkd\.in|youtu\.be)$/u;
// Apps that open links inside themselves often send no referrer at all.
const SOCIAL_APP = /FBAN|FBAV|FB_IAB|Instagram|musical_ly|TikTok|BytedanceWebview/u;

export function classifySource(input: {
  atTable: boolean;
  referrerHost: string | null;
  ownHosts: readonly string[];
  userAgent: string;
}): VisitSource {
  if (input.atTable) return "TABLE_QR";

  const host = input.referrerHost?.toLowerCase().replace(/^www\./u, "") ?? "";
  if (host && SOCIAL_HOST.test(host)) return "SOCIAL";
  if (host && SEARCH_HOST.test(host)) return "SEARCH";
  if (SOCIAL_APP.test(input.userAgent)) return "SOCIAL";

  const own = input.ownHosts.map((value) => value.toLowerCase().replace(/^www\./u, ""));
  return !host || own.includes(host) ? "DIRECT" : "WEBSITE";
}
