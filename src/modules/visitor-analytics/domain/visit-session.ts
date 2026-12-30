export interface StoredVisit {
  visitorId: string;
  visitId: string;
  activeAt: number;
}

export const VISIT_GAP_MS = 30 * 60 * 1000;

/** The same visit goes on until the guest has been away for 30 minutes. */
export function resolveVisit(stored: StoredVisit | null, now: number, newId: () => string): StoredVisit {
  if (!stored) return { visitorId: newId(), visitId: newId(), activeAt: now };
  const sameVisit = now - stored.activeAt < VISIT_GAP_MS;
  return { ...stored, visitId: sameVisit ? stored.visitId : newId(), activeAt: now };
}
