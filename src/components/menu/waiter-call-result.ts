export type WaiterCallResult =
  | { status: "sent" }
  | { status: "already-called" }
  | { status: "wifi-required" }
  | { status: "failed"; message: string };

export const WAITER_CALL_FAILED = "Your call didn't go through. Please try again.";

/** Only a stored call counts as sent: a guest must never be told so otherwise. */
export async function readWaiterCallResult(response: Response): Promise<WaiterCallResult> {
  if (response.status === 403) return { status: "wifi-required" };
  const data = await response.json().catch(() => null) as { alreadyCalled?: boolean; error?: string } | null;
  if (response.ok) return { status: data?.alreadyCalled ? "already-called" : "sent" };
  return {
    status: "failed",
    message: (response.status < 500 && data?.error) || WAITER_CALL_FAILED,
  };
}
