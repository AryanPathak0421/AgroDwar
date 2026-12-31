-- CreateTable
CREATE TABLE "Service" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "group" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,
    "about" TEXT NOT NULL,
    "includes" TEXT[],
    "photo" TEXT,
    "position" INTEGER NOT NULL,
    "home" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Service_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "group" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "mrp" INTEGER NOT NULL,
    "rating" DOUBLE PRECISION NOT NULL,
    "about" TEXT NOT NULL,
    "photo" TEXT,
    "icon" TEXT,
    "soldOut" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL,
    "home" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Machine" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "km" DOUBLE PRECISION NOT NULL,
    "rateHour" INTEGER NOT NULL,
    "rateDay" INTEGER NOT NULL,
    "rateWeek" INTEGER NOT NULL,
    "rateMonth" INTEGER NOT NULL,
    "driver" INTEGER NOT NULL,
    "delivery" INTEGER NOT NULL,
    "deposit" INTEGER NOT NULL,
    "specs" TEXT[],
    "available" BOOLEAN NOT NULL DEFAULT true,
    "photo" TEXT,
    "position" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Machine_pkey" PRIMARY KEY ("id")
);

-- Impossible values are refused, whoever writes them.
ALTER TABLE "Service" ADD CONSTRAINT "Service_price" CHECK ("price" > 0);
ALTER TABLE "Product" ADD CONSTRAINT "Product_price" CHECK ("price" > 0 AND "mrp" >= "price");
ALTER TABLE "Product" ADD CONSTRAINT "Product_rating" CHECK ("rating" BETWEEN 0 AND 5);
ALTER TABLE "Machine" ADD CONSTRAINT "Machine_price" CHECK (
  "rateHour" > 0 AND "rateDay" > 0 AND "rateWeek" > 0 AND "rateMonth" > 0
  AND "driver" >= 0 AND "delivery" >= 0 AND "deposit" >= 0
);
