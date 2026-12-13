-- This migration is idempotent because an early production attempt can create
-- the table before PostgreSQL reaches the foreign-key statement below.
CREATE TABLE IF NOT EXISTS "ListenBrainzSource" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastPreviewedAt" TIMESTAMP(3),
    "lastImportedAt" TIMESTAMP(3),
    "lastError" TEXT,

    CONSTRAINT "ListenBrainzSource_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ListenBrainzSource_userId_username_key" ON "ListenBrainzSource"("userId", "username");
CREATE INDEX IF NOT EXISTS "ListenBrainzSource_userId_idx" ON "ListenBrainzSource"("userId");
CREATE INDEX IF NOT EXISTS "ListenBrainzSource_username_idx" ON "ListenBrainzSource"("username");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ListenBrainzSource_userId_fkey'
  ) THEN
    ALTER TABLE "ListenBrainzSource"
      ADD CONSTRAINT "ListenBrainzSource_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
