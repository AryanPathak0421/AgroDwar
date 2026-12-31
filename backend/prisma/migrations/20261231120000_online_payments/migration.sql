-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "gatewayId" TEXT;

-- CreateTable
CREATE TABLE "PaymentOrder" (
    "id" TEXT NOT NULL,
    "bookingNumber" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "paid" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PaymentOrder_bookingNumber_idx" ON "PaymentOrder"("bookingNumber");

-- CreateIndex
CREATE INDEX "PaymentOrder_paid_createdAt_idx" ON "PaymentOrder"("paid", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_gatewayId_key" ON "Payment"("gatewayId");

-- AddForeignKey
ALTER TABLE "PaymentOrder" ADD CONSTRAINT "PaymentOrder_bookingNumber_fkey" FOREIGN KEY ("bookingNumber") REFERENCES "Booking"("number") ON DELETE CASCADE ON UPDATE CASCADE;

