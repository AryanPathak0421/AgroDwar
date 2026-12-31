-- Only adds columns, so a server of the version before keeps working.
ALTER TABLE "Machine"
  ADD COLUMN "group" TEXT NOT NULL DEFAULT 'Farm machines',
  ADD COLUMN "minHours" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "checked" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "vendorId" TEXT;
ALTER TABLE "Machine" ADD CONSTRAINT "Machine_vendorId_fkey"
  FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Machine" ADD CONSTRAINT "Machine_minHours" CHECK ("minHours" BETWEEN 1 AND 24);

-- Categories for the machines of the starting catalog.
UPDATE "Machine" SET "group" = 'Tractors' WHERE "id" = 'tractor';
UPDATE "Machine" SET "group" = 'Harvesting' WHERE "id" = 'thresher';
UPDATE "Machine" SET "group" = 'Soil preparation' WHERE "id" IN ('rotavator', 'tiller');
UPDATE "Machine" SET "group" = 'Water pumps' WHERE "id" = 'pump';
