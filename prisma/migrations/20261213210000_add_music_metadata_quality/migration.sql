-- Persist a reviewable quality signal alongside canonical MusicBrainz metadata.
-- Existing resolved rows were already accepted through the conservative matcher;
-- their historical confidence is a safe starting quality score.
ALTER TABLE "MusicMetadata"
  ADD COLUMN "canonicalKey" TEXT,
  ADD COLUMN "qualityScore" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "qualityFlags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "qualityCheckedAt" TIMESTAMP(3);

UPDATE "MusicMetadata"
SET
  "qualityScore" = CASE WHEN "status" = 'RESOLVED' THEN "confidence" ELSE 0 END,
  "qualityFlags" = CASE WHEN "status" = 'NO_MATCH' THEN ARRAY['no_safe_match']::TEXT[] ELSE ARRAY[]::TEXT[] END,
  "qualityCheckedAt" = COALESCE("resolvedAt", "updatedAt");

CREATE UNIQUE INDEX "MusicMetadata_canonicalKey_key" ON "MusicMetadata"("canonicalKey");
CREATE INDEX "MusicMetadata_status_qualityScore_updatedAt_idx" ON "MusicMetadata"("status", "qualityScore", "updatedAt");
