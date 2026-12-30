-- Adds visit recording for the super admin. Only new types, tables and
-- indexes: no existing column or row is changed.

-- CreateEnum
CREATE TYPE "VisitSource" AS ENUM ('TABLE_QR', 'DIRECT', 'SEARCH', 'SOCIAL', 'WEBSITE');

-- CreateEnum
CREATE TYPE "VisitDevice" AS ENUM ('PHONE', 'TABLET', 'COMPUTER');

-- CreateEnum
CREATE TYPE "VisitActionType" AS ENUM ('VIEW_ITEM', 'ADD_ITEM', 'PLACE_ORDER', 'CALL_WAITER', 'VIEW_WIFI');

-- CreateTable
CREATE TABLE "MenuVisit" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "visitorId" TEXT NOT NULL,
    "source" "VisitSource" NOT NULL DEFAULT 'DIRECT',
    "device" "VisitDevice" NOT NULL DEFAULT 'PHONE',
    "tableNumber" INTEGER,
    "isReturning" BOOLEAN NOT NULL DEFAULT false,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MenuVisit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MenuVisitAction" (
    "id" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "type" "VisitActionType" NOT NULL,
    "itemId" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MenuVisitAction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MenuVisit_restaurantId_startedAt_idx" ON "MenuVisit"("restaurantId", "startedAt");

-- CreateIndex
CREATE INDEX "MenuVisit_restaurantId_visitorId_idx" ON "MenuVisit"("restaurantId", "visitorId");

-- CreateIndex
CREATE INDEX "MenuVisit_startedAt_idx" ON "MenuVisit"("startedAt");

-- CreateIndex
CREATE INDEX "MenuVisit_lastSeenAt_idx" ON "MenuVisit"("lastSeenAt");

-- CreateIndex
CREATE INDEX "MenuVisitAction_restaurantId_createdAt_idx" ON "MenuVisitAction"("restaurantId", "createdAt");

-- CreateIndex
CREATE INDEX "MenuVisitAction_createdAt_idx" ON "MenuVisitAction"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "MenuVisitAction_visitId_type_itemId_key" ON "MenuVisitAction"("visitId", "type", "itemId");

-- CreateIndex
CREATE INDEX "AuditEvent_occurredAt_idx" ON "AuditEvent"("occurredAt");

-- CreateIndex
CREATE INDEX "OrderTicket_restaurantId_createdAt_idx" ON "OrderTicket"("restaurantId", "createdAt");

-- CreateIndex
CREATE INDEX "OrderTicket_createdAt_idx" ON "OrderTicket"("createdAt");

-- CreateIndex
CREATE INDEX "WaiterCall_createdAt_idx" ON "WaiterCall"("createdAt");

-- AddForeignKey
ALTER TABLE "MenuVisit" ADD CONSTRAINT "MenuVisit_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuVisitAction" ADD CONSTRAINT "MenuVisitAction_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "MenuVisit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuVisitAction" ADD CONSTRAINT "MenuVisitAction_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

