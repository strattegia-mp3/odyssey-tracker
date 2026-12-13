CREATE TABLE "ListenBrainzSource" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastPreviewedAt" TIMESTAMP(3),
    "lastImportedAt" TIMESTAMP(3),
    "lastError" TEXT,

    CONSTRAINT "ListenBrainzSource_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ListenBrainzSource_userId_username_key" ON "ListenBrainzSource"("userId", "username");
CREATE INDEX "ListenBrainzSource_userId_idx" ON "ListenBrainzSource"("userId");
CREATE INDEX "ListenBrainzSource_username_idx" ON "ListenBrainzSource"("username");

ALTER TABLE "ListenBrainzSource"
ADD CONSTRAINT "ListenBrainzSource_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
