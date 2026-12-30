import { NextRequest, NextResponse } from "next/server";
import { withApiLogging } from "@/lib/api-handler";
import { auth } from "@/lib/auth";
import { domainErrorToHttp } from "@/modules/shared/application/domain-error-http";
import { DomainError } from "@/modules/shared/domain/errors";
import { AdminAnalyticsService } from "@/modules/visitor-analytics/application/admin-analytics";
import { parseRange } from "@/modules/visitor-analytics/domain/period";
import { PrismaAnalyticsRepository } from "@/modules/visitor-analytics/infrastructure/prisma/PrismaAnalyticsRepository";

const service = new AdminAnalyticsService(new PrismaAnalyticsRepository());

export const GET = withApiLogging(async function GET(req: NextRequest) {
  const session = await auth();
  const query = req.nextUrl.searchParams;
  try {
    return NextResponse.json(await service.overview(session?.user, {
      range: parseRange(query.get("range")),
      restaurantId: query.get("restaurantId"),
    }));
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    const mapped = domainErrorToHttp(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
});
