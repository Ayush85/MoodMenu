import { isValidTableToken } from "@/lib/table-token";
import type { Clock } from "../../shared/application/ports";
import {
  classifyDevice,
  classifySource,
  isBot,
  isItemAction,
  VISIT_ACTIONS,
  type VisitAction,
} from "../domain/visit";
import type { VisitRepository } from "../ports/visit-repository";

export type VisitMessage = {
  readonly visitId: string;
  readonly visitorId: string;
  readonly action: VisitAction | null;
  readonly itemId: string | null;
  readonly referrerHost: string | null;
  readonly tableNumber: number | null;
  readonly tableToken: string | null;
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u;
const HOST = /^[a-z0-9.-]{1,253}$/iu;

/** Read what the browser sent. null when it isn't a message from our tracker. */
export function parseVisitMessage(body: unknown): VisitMessage | null {
  if (!body || typeof body !== "object") return null;
  const raw = body as Record<string, unknown>;
  const text = (value: unknown, pattern: RegExp) =>
    typeof value === "string" && pattern.test(value) ? value : null;

  const visitId = text(raw.visitId, UUID);
  const visitorId = text(raw.visitorId, UUID);
  if (!visitId || !visitorId) return null;

  const action = raw.action === undefined || raw.action === null ? null : (raw.action as VisitAction);
  if (action !== null && !VISIT_ACTIONS.includes(action)) return null;

  const itemId = text(raw.itemId, /^[A-Za-z0-9_-]{1,64}$/u);
  if (action !== null && isItemAction(action) !== (itemId !== null)) return null;

  const table = Number(raw.tableNumber);
  return {
    visitId,
    visitorId,
    action,
    itemId,
    referrerHost: text(raw.referrerHost, HOST),
    tableNumber: Number.isInteger(table) && table >= 1 && table <= 9999 ? table : null,
    tableToken: text(raw.tableToken, /^[A-Za-z0-9_-]{1,64}$/u),
  };
}

export class RecordVisitService {
  constructor(
    private readonly visits: VisitRepository,
    private readonly clock: Clock = { now: () => new Date() },
    private readonly verifyToken: typeof isValidTableToken = isValidTableToken,
  ) {}

  /** Returns whether the visit was counted. */
  async record(input: {
    slug: string;
    message: VisitMessage;
    userAgent: string | null;
    platformHost: string;
  }): Promise<boolean> {
    const { message, userAgent } = input;
    if (!userAgent || isBot(userAgent)) return false;

    const target = await this.visits.findTarget(input.slug, message.tableNumber);
    if (!target) return false;

    // Same rule as the menu page: a table number only counts with the signed
    // token from that table's printed QR.
    const atTable =
      message.tableNumber !== null &&
      target.tableQrVersion !== null &&
      this.verifyToken(target.restaurantId, message.tableNumber, message.tableToken, target.tableQrVersion);

    const at = this.clock.now();
    const saved = await this.visits.saveVisit({
      id: message.visitId,
      restaurantId: target.restaurantId,
      visitorId: message.visitorId,
      source: classifySource({
        atTable,
        referrerHost: message.referrerHost,
        ownHosts: [input.platformHost, ...(target.customDomain ? [target.customDomain] : [])],
        userAgent,
      }),
      device: classifyDevice(userAgent),
      tableNumber: atTable ? message.tableNumber : null,
      at,
    });

    if (saved && message.action) {
      await this.visits.saveAction({
        visitId: message.visitId,
        restaurantId: target.restaurantId,
        type: message.action,
        itemId: message.itemId,
        at,
      });
    }
    return saved;
  }
}
