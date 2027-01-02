-- Only adds tables and a column, so a server of the version before keeps working.
CREATE TABLE "VendorPlan" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "monthly" INTEGER NOT NULL,
  "yearly" INTEGER NOT NULL,
  "points" TEXT[],
  "position" INTEGER NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VendorPlan_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "VendorPlan_price" CHECK ("monthly" > 0 AND "yearly" > 0)
);

CREATE TABLE "Subscription" (
  "id" SERIAL NOT NULL,
  "vendorId" TEXT NOT NULL,
  "plan" TEXT NOT NULL,
  "period" TEXT NOT NULL,
  "price" INTEGER NOT NULL,
  "startsOn" TEXT NOT NULL,
  "endsOn" TEXT NOT NULL,
  "cancelledOn" TEXT,
  "reason" TEXT,
  "by" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Subscription_period" CHECK ("period" IN ('Monthly', 'Yearly')),
  CONSTRAINT "Subscription_price" CHECK ("price" > 0),
  CONSTRAINT "Subscription_days" CHECK ("endsOn" >= "startsOn")
);
CREATE INDEX "Subscription_vendorId_idx" ON "Subscription"("vendorId");
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_vendorId_fkey"
  FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Payment" ADD COLUMN "subscriptionId" INTEGER;
CREATE INDEX "Payment_subscriptionId_idx" ON "Payment"("subscriptionId");
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_subscriptionId_fkey"
  FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;
