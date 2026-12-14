-- Public MusicBrainz enrichment cache. The cache is shared across listens so
-- rate-limited upstream requests are made once per unique recording.
CREATE TYPE "MusicMetadataSource" AS ENUM ('RECORDING_MBID', 'TEXT_SEARCH');
CREATE TYPE "MusicMetadataStatus" AS ENUM ('PENDING', 'RESOLVED', 'NO_MATCH', 'ERROR');

CREATE TABLE "MusicMetadata" (
  "id" TEXT NOT NULL,
  "lookupKey" TEXT NOT NULL,
  "recordingMbid" TEXT,
  "releaseMbid" TEXT,
  "releaseGroupMbid" TEXT,
  "artistMbids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "title" TEXT NOT NULL,
  "artistName" TEXT NOT NULL,
  "albumName" TEXT,
  "releaseDate" TEXT,
  "durationMs" INTEGER,
  "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "coverArtUrl" TEXT,
  "source" "MusicMetadataSource" NOT NULL,
  "confidence" INTEGER NOT NULL DEFAULT 0,
  "status" "MusicMetadataStatus" NOT NULL DEFAULT 'PENDING',
  "lastError" TEXT,
  "resolvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MusicMetadata_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MusicMetadata_lookupKey_key" ON "MusicMetadata"("lookupKey");
CREATE UNIQUE INDEX "MusicMetadata_recordingMbid_key" ON "MusicMetadata"("recordingMbid");
CREATE INDEX "MusicMetadata_status_updatedAt_idx" ON "MusicMetadata"("status", "updatedAt");

ALTER TABLE "ListenBrainzListen" ADD COLUMN "musicMetadataId" TEXT;
CREATE INDEX "ListenBrainzListen_musicMetadataId_idx" ON "ListenBrainzListen"("musicMetadataId");
ALTER TABLE "ListenBrainzListen" ADD CONSTRAINT "ListenBrainzListen_musicMetadataId_fkey"
  FOREIGN KEY ("musicMetadataId") REFERENCES "MusicMetadata"("id") ON DELETE SET NULL ON UPDATE CASCADE;
