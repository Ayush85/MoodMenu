import { allowedNextStatuses, canAdvanceOrder, type OrderCapability } from "@/modules/ordering/domain/order-status";
import type { ActorType, OrderStatus, StaffRole } from "./types";

function orderCapability(
  actorType: ActorType | undefined,
  staffRole: StaffRole | undefined,
): OrderCapability | null {
  if (actorType === "USER") return "OWNER";
  if (staffRole === "WAITER") return "WAITER";
  if (staffRole === "COOK" || staffRole === "CHEF") return "KITCHEN";
  return null;
}

/** The changes the server will accept for this order, from the same rules it uses. */
export function getAvailableOrderStatuses(
  actorType: ActorType | undefined,
  staffRole: StaffRole | undefined,
  currentStatus: OrderStatus,
): OrderStatus[] {
  const capability = orderCapability(actorType, staffRole);
  if (!capability) return [];
  return allowedNextStatuses[currentStatus].filter((status) => canAdvanceOrder(capability, status));
}

export function getNextSuggestedStatus(
  actorType: ActorType | undefined,
  staffRole: StaffRole | undefined,
  currentStatus: OrderStatus,
): OrderStatus | null {
  if (actorType === "USER") {
    if (currentStatus === "NEW") return "PREPARING";
    if (currentStatus === "PREPARING") return "SERVED";
    if (currentStatus === "SERVED") return "PAID";
    return null;
  }

  if (staffRole === "WAITER") {
    if (currentStatus === "NEW" || currentStatus === "PREPARING") return "SERVED";
    if (currentStatus === "SERVED") return "PAID";
    return null;
  }

  if (staffRole === "COOK" || staffRole === "CHEF") {
    if (currentStatus === "NEW") return "PREPARING";
    if (currentStatus === "PREPARING") return "SERVED";
  }

  return null;
}
