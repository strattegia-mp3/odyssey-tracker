CREATE TABLE "ListenBrainzListen" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "listenedAt" TIMESTAMP(3) NOT NULL,
    "trackName" TEXT NOT NULL,
    "artistName" TEXT NOT NULL,
    "releaseName" TEXT,
    "recordingMbid" TEXT,
    "durationMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ListenBrainzListen_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ListenBrainzListen_sourceId_dedupeKey_key" ON "ListenBrainzListen"("sourceId", "dedupeKey");
CREATE INDEX "ListenBrainzListen_userId_listenedAt_idx" ON "ListenBrainzListen"("userId", "listenedAt");
CREATE INDEX "ListenBrainzListen_sourceId_listenedAt_idx" ON "ListenBrainzListen"("sourceId", "listenedAt");
ALTER TABLE "ListenBrainzListen" ADD CONSTRAINT "ListenBrainzListen_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ListenBrainzListen" ADD CONSTRAINT "ListenBrainzListen_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "ListenBrainzSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;
