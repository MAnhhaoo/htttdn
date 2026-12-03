-- 1. Merge VendorOrder fields into Order (preserving all historical order-vendor & fulfillment state)
ALTER TABLE "Order"
  ADD COLUMN "vendorId" UUID,
  ADD COLUMN "fulfillmentStatus" "VendorOrderStatus" NOT NULL DEFAULT 'pending',
  ADD COLUMN "vendorNotes" VARCHAR(1000);

UPDATE "Order" o
SET "vendorId" = vo."vendorId",
    "fulfillmentStatus" = vo."status",
    "vendorNotes" = vo."notes"
FROM "VendorOrder" vo
WHERE vo."orderId" = o.id;

UPDATE "Order" o
SET "vendorId" = sub."vendorId",
    "fulfillmentStatus" = CASE o."status"
      WHEN 'completed' THEN 'delivered'::"VendorOrderStatus"
      WHEN 'cancelled' THEN 'cancelled'::"VendorOrderStatus"
      WHEN 'shipping' THEN 'shipping'::"VendorOrderStatus"
      WHEN 'processing' THEN 'processing'::"VendorOrderStatus"
      WHEN 'confirmed' THEN 'confirmed'::"VendorOrderStatus"
      ELSE 'pending'::"VendorOrderStatus"
    END
FROM (
  SELECT DISTINCT ON (od."orderId")
    od."orderId",
    p."vendorId"
  FROM "OrderDetail" od
  JOIN "ProductVariant" pv ON pv.id = od."productVariantId"
  JOIN "ProductColor" pc ON pc.id = pv."productColorId"
  JOIN "Product" p ON p.id = pc."productId"
  WHERE p."vendorId" IS NOT NULL
) sub
WHERE o.id = sub."orderId"
  AND o."vendorId" IS NULL;

ALTER TABLE "Order"
  ADD CONSTRAINT "Order_vendorId_fkey"
  FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "Order_vendorId_idx" ON "Order"("vendorId");
CREATE INDEX "Order_vendorId_createdAt_idx" ON "Order"("vendorId", "createdAt");
CREATE INDEX "Order_vendorId_status_idx" ON "Order"("vendorId", "status");
CREATE INDEX "Order_vendorId_fulfillmentStatus_idx" ON "Order"("vendorId", "fulfillmentStatus");

-- 2. Drop VendorOrder foreign keys, indexes, and table
ALTER TABLE "OrderDetail" DROP CONSTRAINT IF EXISTS "OrderDetail_vendorOrderId_fkey";
DROP INDEX IF EXISTS "OrderDetail_vendorOrderId_idx";
ALTER TABLE "OrderDetail" DROP COLUMN "vendorOrderId";

ALTER TABLE "Shipment" DROP CONSTRAINT IF EXISTS "Shipment_vendorOrderId_fkey";
DROP INDEX IF EXISTS "Shipment_vendorOrderId_key";
ALTER TABLE "Shipment" DROP COLUMN "vendorOrderId";

DROP TABLE "VendorOrder";

-- 3. Drop Attendance, Payroll, and SalaryHistory tables, enums, and Employee compensation columns
DROP TABLE "EmployeeAttendance";
DROP TABLE "EmployeePayroll";
DROP TABLE "EmployeeSalaryHistory";
DROP TYPE "AttendanceStatus";
DROP TYPE "PayrollStatus";

ALTER TABLE "Employee"
  DROP COLUMN "salary",
  DROP COLUMN "hourlyRate";

-- 4. Drop unused redundant columns
ALTER TABLE "Client" DROP COLUMN "loyaltyPoints";

DROP INDEX IF EXISTS "Payment_transactionCode_key";
ALTER TABLE "Payment"
  DROP COLUMN "transactionCode",
  DROP COLUMN "gateway",
  DROP COLUMN "gatewayResponse";

ALTER TABLE "Shipment"
  DROP COLUMN "pickupAddress",
  DROP COLUMN "estimatedDelivery";

ALTER TABLE "Cart" DROP COLUMN "deletedAt";

ALTER TABLE "Vendor" DROP COLUMN "commissionRate";
