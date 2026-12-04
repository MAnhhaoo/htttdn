-- CreateEnum
CREATE TYPE "PromotionStatus" AS ENUM ('draft', 'active', 'inactive', 'expired');

-- CreateEnum
CREATE TYPE "StockMovementType" AS ENUM ('import', 'sale', 'return_restock', 'adjustment');

-- AlterTable: Order (additive breakdown of 3-tier discounts)
ALTER TABLE "Order"
  ADD COLUMN IF NOT EXISTS "productPromoDiscount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "invoiceTierDiscount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "voucherDiscount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "appliedPromotionSummary" JSONB;

-- AlterTable: Voucher (link optional annual promotion campaign)
ALTER TABLE "Voucher"
  ADD COLUMN IF NOT EXISTS "campaignId" UUID;

-- CreateTable: PromotionCampaign
CREATE TABLE "PromotionCampaign" (
  "id" UUID NOT NULL,
  "code" VARCHAR(50) NOT NULL,
  "name" VARCHAR(255) NOT NULL,
  "description" TEXT,
  "year" INTEGER NOT NULL,
  "season" VARCHAR(100),
  "startDate" TIMESTAMP(3) NOT NULL,
  "endDate" TIMESTAMP(3) NOT NULL,
  "status" "PromotionStatus" NOT NULL DEFAULT 'draft',
  "isActive" BOOLEAN NOT NULL DEFAULT false,
  "adminId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "deletedAt" TIMESTAMP(3),

  CONSTRAINT "PromotionCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable: PromotionProductDiscount
CREATE TABLE "PromotionProductDiscount" (
  "id" UUID NOT NULL,
  "campaignId" UUID NOT NULL,
  "productId" UUID NOT NULL,
  "discountType" "DiscountType" NOT NULL,
  "discountValue" DECIMAL(12,2) NOT NULL,
  "maxDiscountAmount" DECIMAL(12,2),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3),

  CONSTRAINT "PromotionProductDiscount_pkey" PRIMARY KEY ("id")
);

-- CreateTable: PromotionInvoiceTier
CREATE TABLE "PromotionInvoiceTier" (
  "id" UUID NOT NULL,
  "campaignId" UUID NOT NULL,
  "tierName" VARCHAR(100) NOT NULL,
  "invoiceType" VARCHAR(50) NOT NULL DEFAULT 'standard',
  "minOrderAmount" DECIMAL(12,2) NOT NULL,
  "maxOrderAmount" DECIMAL(12,2),
  "discountType" "DiscountType" NOT NULL,
  "discountValue" DECIMAL(12,2) NOT NULL,
  "maxDiscountAmount" DECIMAL(12,2),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3),

  CONSTRAINT "PromotionInvoiceTier_pkey" PRIMARY KEY ("id")
);

-- CreateTable: StockMovement
CREATE TABLE "StockMovement" (
  "id" UUID NOT NULL,
  "productVariantId" UUID NOT NULL,
  "type" "StockMovementType" NOT NULL,
  "quantityChange" INTEGER NOT NULL,
  "previousStock" INTEGER NOT NULL,
  "newStock" INTEGER NOT NULL,
  "note" VARCHAR(500),
  "referenceOrderId" UUID,
  "actorRole" VARCHAR(50),
  "actorId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PromotionCampaign_code_key" ON "PromotionCampaign"("code");
CREATE INDEX "PromotionCampaign_year_isActive_status_idx" ON "PromotionCampaign"("year", "isActive", "status");
CREATE INDEX "PromotionCampaign_isActive_status_startDate_endDate_idx" ON "PromotionCampaign"("isActive", "status", "startDate", "endDate");
CREATE INDEX "PromotionCampaign_deletedAt_year_createdAt_idx" ON "PromotionCampaign"("deletedAt", "year", "createdAt");

CREATE UNIQUE INDEX "PromotionProductDiscount_campaignId_productId_key" ON "PromotionProductDiscount"("campaignId", "productId");
CREATE INDEX "PromotionProductDiscount_productId_deletedAt_idx" ON "PromotionProductDiscount"("productId", "deletedAt");
CREATE INDEX "PromotionProductDiscount_campaignId_deletedAt_idx" ON "PromotionProductDiscount"("campaignId", "deletedAt");

CREATE INDEX "PromotionInvoiceTier_campaignId_deletedAt_minOrderAmount_idx" ON "PromotionInvoiceTier"("campaignId", "deletedAt", "minOrderAmount");

CREATE INDEX "StockMovement_productVariantId_createdAt_idx" ON "StockMovement"("productVariantId", "createdAt");
CREATE INDEX "StockMovement_type_createdAt_idx" ON "StockMovement"("type", "createdAt");
CREATE INDEX "StockMovement_referenceOrderId_idx" ON "StockMovement"("referenceOrderId");

CREATE INDEX "Voucher_campaignId_idx" ON "Voucher"("campaignId");

-- AddForeignKey
ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "PromotionCampaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PromotionCampaign" ADD CONSTRAINT "PromotionCampaign_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "Admin"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PromotionProductDiscount" ADD CONSTRAINT "PromotionProductDiscount_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "PromotionCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PromotionProductDiscount" ADD CONSTRAINT "PromotionProductDiscount_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PromotionInvoiceTier" ADD CONSTRAINT "PromotionInvoiceTier_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "PromotionCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_productVariantId_fkey" FOREIGN KEY ("productVariantId") REFERENCES "ProductVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
