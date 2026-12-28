-- CreateTable
CREATE TABLE "saved_hands" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "board" TEXT NOT NULL,
    "seats" TEXT NOT NULL,
    "allInStreet" TEXT,
    "pot" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_hands_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "saved_hands_sessionId_board_seats_key" ON "saved_hands"("sessionId", "board", "seats");

-- AddForeignKey
ALTER TABLE "saved_hands" ADD CONSTRAINT "saved_hands_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
