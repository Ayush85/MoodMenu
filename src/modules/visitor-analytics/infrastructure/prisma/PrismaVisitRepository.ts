import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import type { VisitRecord, VisitRepository, VisitTarget } from "../../ports/visit-repository";

export class PrismaVisitRepository implements VisitRepository {
  async findTarget(slug: string, tableNumber: number | null): Promise<VisitTarget | null> {
    const restaurant = await prisma.restaurant.findUnique({
      where: { slug },
      select: {
        id: true,
        isSuspended: true,
        customDomain: true,
        // No table is numbered 0, so this loads nothing without a table.
        tables: { where: { number: tableNumber ?? 0 }, select: { qrVersion: true } },
      },
    });
    if (!restaurant || restaurant.isSuspended) return null;
    return {
      restaurantId: restaurant.id,
      customDomain: restaurant.customDomain,
      tableQrVersion: restaurant.tables[0]?.qrVersion ?? null,
    };
  }

  async saveVisit(visit: VisitRecord): Promise<boolean> {
    // One statement, so two messages arriving together can't start two visits.
    // A guest who opened the link first and then scanned the table's QR
    // becomes a table visit.
    const changed = await prisma.$executeRaw`
      INSERT INTO "MenuVisit"
        ("id", "restaurantId", "visitorId", "source", "device", "tableNumber", "isReturning", "startedAt", "lastSeenAt")
      VALUES (
        ${visit.id}, ${visit.restaurantId}, ${visit.visitorId},
        ${visit.source}::"VisitSource", ${visit.device}::"VisitDevice", ${visit.tableNumber}::int,
        EXISTS (
          SELECT 1 FROM "MenuVisit"
          WHERE "restaurantId" = ${visit.restaurantId} AND "visitorId" = ${visit.visitorId}
        ),
        ${visit.at}::timestamp, ${visit.at}::timestamp
      )
      ON CONFLICT ("id") DO UPDATE SET
        "lastSeenAt" = GREATEST("MenuVisit"."lastSeenAt", EXCLUDED."lastSeenAt"),
        "tableNumber" = COALESCE(EXCLUDED."tableNumber", "MenuVisit"."tableNumber"),
        "source" = CASE
          WHEN EXCLUDED."source" = 'TABLE_QR' THEN EXCLUDED."source"
          ELSE "MenuVisit"."source"
        END
      WHERE "MenuVisit"."restaurantId" = EXCLUDED."restaurantId"
        AND "MenuVisit"."visitorId" = EXCLUDED."visitorId"
    `;
    return changed > 0;
  }

  async saveAction(action: Parameters<VisitRepository["saveAction"]>[0]): Promise<void> {
    if (action.itemId) {
      const item = await prisma.menuItem.findFirst({
        where: { id: action.itemId, category: { restaurantId: action.restaurantId } },
        select: { id: true },
      });
      if (!item) return;
    }
    await prisma.$executeRaw`
      INSERT INTO "MenuVisitAction" ("id", "visitId", "restaurantId", "type", "itemId", "createdAt")
      VALUES (
        ${randomUUID()}, ${action.visitId}, ${action.restaurantId},
        ${action.type}::"VisitActionType", ${action.itemId ?? ""}, ${action.at}::timestamp
      )
      ON CONFLICT ("visitId", "type", "itemId") DO NOTHING
    `;
  }
}
