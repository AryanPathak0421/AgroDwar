-- Only adds tables, columns and indexes, so a server of the version before keeps working.
-- AlterTable
ALTER TABLE "Admin" ADD COLUMN     "active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "role" TEXT NOT NULL DEFAULT 'super';

-- AlterTable
ALTER TABLE "Vendor" ADD COLUMN     "payMobile" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "qr" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "specialRate" INTEGER,
ADD COLUMN     "upi" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "Withdrawal" ADD COLUMN     "changed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "mobile" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "qr" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "upi" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "maxOwed" INTEGER NOT NULL DEFAULT 2000;

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "awaitingPayment" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "discount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "platformAmount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "settledAt" TIMESTAMPTZ,
ADD COLUMN     "specialRate" INTEGER,
ADD COLUMN     "vendorAmount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "BookingEvent" ADD COLUMN     "office" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Category" (
    "id" SERIAL NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "commission" INTEGER NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommissionChange" (
    "id" SERIAL NOT NULL,
    "categoryId" INTEGER NOT NULL,
    "from" INTEGER NOT NULL,
    "to" INTEGER NOT NULL,
    "by" TEXT NOT NULL,
    "at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommissionChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookingLine" (
    "id" SERIAL NOT NULL,
    "bookingNumber" INTEGER NOT NULL,
    "itemId" TEXT,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "amount" INTEGER NOT NULL,
    "rate" INTEGER NOT NULL,
    "commission" INTEGER,

    CONSTRAINT "BookingLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LedgerEntry" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "bank" INTEGER NOT NULL DEFAULT 0,
    "held" INTEGER NOT NULL DEFAULT 0,
    "wallet" INTEGER NOT NULL DEFAULT 0,
    "owed" INTEGER NOT NULL DEFAULT 0,
    "income" INTEGER NOT NULL DEFAULT 0,
    "vendorId" TEXT,
    "bookingNumber" INTEGER,
    "paymentId" INTEGER,
    "by" TEXT NOT NULL,
    "at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LedgerEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Refund" (
    "id" SERIAL NOT NULL,
    "bookingNumber" INTEGER NOT NULL,
    "gatewayPayment" TEXT NOT NULL,
    "gatewayId" TEXT,
    "amount" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'started',
    "reason" TEXT NOT NULL,
    "problem" TEXT,
    "by" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "doneAt" TIMESTAMPTZ,

    CONSTRAINT "Refund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebhookEvent" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebhookEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" SERIAL NOT NULL,
    "by" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "body" JSONB NOT NULL,
    "at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Category_kind_name_key" ON "Category"("kind", "name");

-- CreateIndex
CREATE INDEX "CommissionChange_categoryId_idx" ON "CommissionChange"("categoryId");

-- CreateIndex
CREATE INDEX "BookingLine_bookingNumber_idx" ON "BookingLine"("bookingNumber");

-- CreateIndex
CREATE UNIQUE INDEX "LedgerEntry_key_key" ON "LedgerEntry"("key");

-- CreateIndex
CREATE INDEX "LedgerEntry_vendorId_id_idx" ON "LedgerEntry"("vendorId", "id");

-- CreateIndex
CREATE INDEX "LedgerEntry_bookingNumber_idx" ON "LedgerEntry"("bookingNumber");

-- CreateIndex
CREATE INDEX "LedgerEntry_at_idx" ON "LedgerEntry"("at");

-- CreateIndex
CREATE UNIQUE INDEX "Refund_gatewayId_key" ON "Refund"("gatewayId");

-- CreateIndex
CREATE INDEX "Refund_bookingNumber_idx" ON "Refund"("bookingNumber");

-- CreateIndex
CREATE INDEX "Refund_status_idx" ON "Refund"("status");

-- CreateIndex
CREATE INDEX "AuditLog_at_idx" ON "AuditLog"("at");

-- CreateIndex
CREATE INDEX "Booking_vendorId_idx" ON "Booking"("vendorId");

-- CreateIndex
CREATE INDEX "Booking_settledAt_idx" ON "Booking"("settledAt");

-- AddForeignKey
ALTER TABLE "CommissionChange" ADD CONSTRAINT "CommissionChange_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingLine" ADD CONSTRAINT "BookingLine_bookingNumber_fkey" FOREIGN KEY ("bookingNumber") REFERENCES "Booking"("number") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_bookingNumber_fkey" FOREIGN KEY ("bookingNumber") REFERENCES "Booking"("number") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_bookingNumber_fkey" FOREIGN KEY ("bookingNumber") REFERENCES "Booking"("number") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Services that vendors make up themselves.
ALTER TABLE "Service" ADD COLUMN "vendorId" TEXT, ADD COLUMN "available" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Service" ADD CONSTRAINT "Service_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The same name in other capitals is the same category.
CREATE UNIQUE INDEX "Category_kind_lower" ON "Category" ("kind", lower("name"));
ALTER TABLE "Category" ADD CONSTRAINT "Category_commission" CHECK ("commission" BETWEEN 0 AND 100);
ALTER TABLE "BookingLine" ADD CONSTRAINT "BookingLine_rate" CHECK ("rate" BETWEEN 0 AND 100);
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_amount" CHECK ("amount" > 0);
ALTER TABLE "Admin" ADD CONSTRAINT "Admin_role" CHECK ("role" IN ('super', 'finance', 'catalog', 'support'));
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_balanced" CHECK ("bank" + "owed" = "held" + "wallet" + "income");

CREATE FUNCTION "ledger_is_final"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'The ledger is never changed. Add another entry';
END $$;
CREATE TRIGGER "LedgerEntry_final" BEFORE UPDATE OR DELETE ON "LedgerEntry" FOR EACH ROW EXECUTE FUNCTION "ledger_is_final"();

-- Vendors with a percent of their own keep it.
UPDATE "Vendor" SET "specialRate" = "commission"
WHERE "commission" <> COALESCE((SELECT "vendorCommission" FROM "Settings" WHERE "id" = 1), 10);
