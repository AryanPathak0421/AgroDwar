-- Only adds columns with defaults, so a server of the version before keeps working.
ALTER TABLE "Notice" ADD COLUMN "audience" TEXT NOT NULL DEFAULT 'customers', ADD COLUMN "sentBy" TEXT;
ALTER TABLE "Notice" ADD CONSTRAINT "Notice_audience" CHECK ("audience" IN ('customers', 'vendors', 'everyone'));
ALTER TABLE "Vendor" ADD COLUMN "newsSeenAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
