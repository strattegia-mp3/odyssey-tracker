ALTER TABLE "ListenBrainzSource"
  ADD COLUMN "historyImportCursor" INTEGER,
  ADD COLUMN "historyImportComplete" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "historyImportedCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "historyScannedCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "totalListensEstimate" INTEGER;
