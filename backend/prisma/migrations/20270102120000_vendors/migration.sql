-- Only adds columns and tables, so a server of the version before keeps working.
-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "code" TEXT,
ADD COLUMN     "codeTries" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "direct" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "passedBy" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "photos" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "stock" INTEGER,
ADD COLUMN     "vendorId" TEXT;

-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "minWithdrawal" INTEGER NOT NULL DEFAULT 500,
ADD COLUMN     "vendorCommission" INTEGER NOT NULL DEFAULT 10;

-- AlterTable
ALTER TABLE "Vendor" ADD COLUMN     "account" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "address" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "approvedAt" TIMESTAMPTZ,
ADD COLUMN     "askedKinds" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "closes" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "days" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "gst" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "holder" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "ifsc" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "online" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "opens" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "ownerName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "papers" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "pin" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "radius" INTEGER NOT NULL DEFAULT 10,
ADD COLUMN     "rejected" TEXT,
ADD COLUMN     "seenNotice" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "submittedAt" TIMESTAMPTZ;

-- CreateTable
CREATE TABLE "VendorSession" (
    "id" UUID NOT NULL,
    "vendorId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VendorSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorItem" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "baseId" TEXT,
    "data" JSONB NOT NULL,
    "live" JSONB,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "reason" TEXT,
    "available" BOOLEAN NOT NULL DEFAULT true,
    "requestedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VendorItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Withdrawal" (
    "id" SERIAL NOT NULL,
    "vendorId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "holder" TEXT NOT NULL,
    "account" TEXT NOT NULL,
    "ifsc" TEXT NOT NULL,
    "reason" TEXT,
    "paymentId" INTEGER,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMPTZ,

    CONSTRAINT "Withdrawal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorNotice" (
    "id" SERIAL NOT NULL,
    "vendorId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "bookingNumber" INTEGER,
    "at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VendorNotice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VendorSession_tokenHash_key" ON "VendorSession"("tokenHash");

-- CreateIndex
CREATE INDEX "VendorSession_vendorId_idx" ON "VendorSession"("vendorId");

-- CreateIndex
CREATE INDEX "VendorItem_status_requestedAt_idx" ON "VendorItem"("status", "requestedAt");

-- CreateIndex
CREATE UNIQUE INDEX "VendorItem_vendorId_kind_baseId_key" ON "VendorItem"("vendorId", "kind", "baseId");

-- CreateIndex
CREATE UNIQUE INDEX "Withdrawal_paymentId_key" ON "Withdrawal"("paymentId");

-- CreateIndex
CREATE INDEX "Withdrawal_vendorId_idx" ON "Withdrawal"("vendorId");

-- CreateIndex
CREATE INDEX "Withdrawal_status_createdAt_idx" ON "Withdrawal"("status", "createdAt");

-- CreateIndex
CREATE INDEX "VendorNotice_vendorId_id_idx" ON "VendorNotice"("vendorId", "id");

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorSession" ADD CONSTRAINT "VendorSession_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorItem" ADD CONSTRAINT "VendorItem_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Withdrawal" ADD CONSTRAINT "Withdrawal_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Withdrawal" ADD CONSTRAINT "Withdrawal_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorNotice" ADD CONSTRAINT "VendorNotice_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Nothing impossible gets in, whatever the code does.
ALTER TABLE "Product" ADD CONSTRAINT "Product_stock" CHECK ("stock" >= 0);
ALTER TABLE "Withdrawal" ADD CONSTRAINT "Withdrawal_amount" CHECK ("amount" > 0);
-- Vendors that an admin had approved already.
UPDATE "Vendor" SET "approvedAt" = now() WHERE "active";
