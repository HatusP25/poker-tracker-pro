-- CreateTable
CREATE TABLE "prize_pools" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "contribution" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "baseBuyIn" DOUBLE PRECISION NOT NULL,
    "trophyCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "firstPct" INTEGER NOT NULL DEFAULT 50,
    "secondPct" INTEGER NOT NULL DEFAULT 30,
    "thirdPct" INTEGER NOT NULL DEFAULT 20,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "prize_pools_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "prize_pools_groupId_startDate_idx" ON "prize_pools"("groupId", "startDate");

-- AddForeignKey
ALTER TABLE "prize_pools" ADD CONSTRAINT "prize_pools_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

