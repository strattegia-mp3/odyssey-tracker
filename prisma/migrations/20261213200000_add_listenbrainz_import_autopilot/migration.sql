-- Persist the user-controlled ListenBrainz import autopilot. The cursor and
-- counters already make each 1,000-listen request idempotent; these fields
-- only record whether Odyssey should resume it on the next visit.
ALTER TABLE "ListenBrainzSource"
  ADD COLUMN "autoImportEnabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "autoImportPausedAt" TIMESTAMP(3),
  ADD COLUMN "lastAutomaticImportAt" TIMESTAMP(3);
