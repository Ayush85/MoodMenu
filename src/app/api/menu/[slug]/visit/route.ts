import { NextRequest, NextResponse } from "next/server";
import { withApiLogging } from "@/lib/api-handler";
import { auth } from "@/lib/auth";
import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { getPlatformHostname } from "@/lib/site-host";
import { parseVisitMessage, RecordVisitService } from "@/modules/visitor-analytics/application/record-visit";
import { PrismaVisitRepository } from "@/modules/visitor-analytics/infrastructure/prisma/PrismaVisitRepository";

const service = new RecordVisitService(new PrismaVisitRepository());

// Every guest in a restaurant can share one WiFi address, so this is far above
// a full house and only stops floods.
const LIMIT = 3000;
const WINDOW_MS = 10 * 60 * 1000;

// Always 204, counted or not: the menu page never waits on or reads this.
export const POST = withApiLogging(async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const done = new NextResponse(null, { status: 204 });

  // Other sites can't send JSON here without a CORS preflight, which fails.
  if (!req.headers.get("content-type")?.startsWith("application/json")) return done;
  if (!checkRateLimit(`visit:${getClientIp(req)}`, LIMIT, WINDOW_MS).allowed) return done;

  const message = parseVisitMessage(await req.json().catch(() => null));
  if (!message) return done;

  // Owners and staff who are signed in are not guests.
  const session = await auth();
  if (session?.user?.id && session.user.role !== "CUSTOMER") return done;

  const { slug } = await params;
  await service.record({
    slug,
    message,
    userAgent: req.headers.get("user-agent"),
    platformHost: getPlatformHostname(),
  });
  return done;
});
