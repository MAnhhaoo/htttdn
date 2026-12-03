-- Ensure soft-delete columns added after baseline exist before indexing
ALTER TABLE "SurveyQuestion" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);
ALTER TABLE "SurveyOption" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);
ALTER TABLE "ProductFavorite" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);
ALTER TABLE "CartItem" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);

-- Composite B-tree indexes aligned with schema.prisma and frequent query patterns
CREATE INDEX IF NOT EXISTS "Admin_status_deletedAt_createdAt_idx" ON "Admin"("status", "deletedAt", "createdAt");
CREATE INDEX IF NOT EXISTS "Employee_status_deletedAt_department_idx" ON "Employee"("status", "deletedAt", "department");
CREATE INDEX IF NOT EXISTS "Employee_status_createdAt_idx" ON "Employee"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "Client_deletedAt_status_createdAt_idx" ON "Client"("deletedAt", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "Client_deletedAt_createdAt_idx" ON "Client"("deletedAt", "createdAt");
CREATE INDEX IF NOT EXISTS "Vendor_approvalStatus_status_deletedAt_createdAt_idx" ON "Vendor"("approvalStatus", "status", "deletedAt", "createdAt");
CREATE INDEX IF NOT EXISTS "Vendor_status_deletedAt_createdAt_idx" ON "Vendor"("status", "deletedAt", "createdAt");
CREATE INDEX IF NOT EXISTS "Vendor_renewalRequested_idx" ON "Vendor"("renewalRequested");
CREATE INDEX IF NOT EXISTS "Vendor_subscriptionExpiresAt_idx" ON "Vendor"("subscriptionExpiresAt");
CREATE INDEX IF NOT EXISTS "Survey_vendorId_deletedAt_status_createdAt_idx" ON "Survey"("vendorId", "deletedAt", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "Survey_adminId_deletedAt_status_createdAt_idx" ON "Survey"("adminId", "deletedAt", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "Survey_deletedAt_status_createdAt_idx" ON "Survey"("deletedAt", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "SurveyQuestion_surveyId_deletedAt_position_idx" ON "SurveyQuestion"("surveyId", "deletedAt", "position");
CREATE INDEX IF NOT EXISTS "SurveyOption_questionId_deletedAt_position_idx" ON "SurveyOption"("questionId", "deletedAt", "position");
CREATE INDEX IF NOT EXISTS "SurveyResponse_clientId_createdAt_idx" ON "SurveyResponse"("clientId", "createdAt");
CREATE INDEX IF NOT EXISTS "SurveyAnswer_questionId_createdAt_idx" ON "SurveyAnswer"("questionId", "createdAt");
CREATE INDEX IF NOT EXISTS "SurveyAnswer_questionId_optionId_idx" ON "SurveyAnswer"("questionId", "optionId");
CREATE INDEX IF NOT EXISTS "SurveyAnswer_questionId_ratingValue_idx" ON "SurveyAnswer"("questionId", "ratingValue");
CREATE INDEX IF NOT EXISTS "Notification_clientId_createdAt_idx" ON "Notification"("clientId", "createdAt");
CREATE INDEX IF NOT EXISTS "Notification_vendorId_createdAt_idx" ON "Notification"("vendorId", "createdAt");
CREATE INDEX IF NOT EXISTS "Notification_adminId_createdAt_idx" ON "Notification"("adminId", "createdAt");
CREATE INDEX IF NOT EXISTS "Notification_vendorId_type_createdAt_idx" ON "Notification"("vendorId", "type", "createdAt");
CREATE INDEX IF NOT EXISTS "Notification_surveyId_vendorId_createdAt_idx" ON "Notification"("surveyId", "vendorId", "createdAt");
CREATE INDEX IF NOT EXISTS "Voucher_deletedAt_createdAt_idx" ON "Voucher"("deletedAt", "createdAt");
CREATE INDEX IF NOT EXISTS "Voucher_vendorId_deletedAt_createdAt_idx" ON "Voucher"("vendorId", "deletedAt", "createdAt");
CREATE INDEX IF NOT EXISTS "VoucherDetail_voucherId_reversedAt_orderId_idx" ON "VoucherDetail"("voucherId", "reversedAt", "orderId");
CREATE INDEX IF NOT EXISTS "Category_deletedAt_createdAt_idx" ON "Category"("deletedAt", "createdAt");
CREATE INDEX IF NOT EXISTS "Product_deletedAt_status_createdAt_idx" ON "Product"("deletedAt", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "Product_categoryId_deletedAt_status_createdAt_idx" ON "Product"("categoryId", "deletedAt", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "Product_vendorId_deletedAt_status_createdAt_idx" ON "Product"("vendorId", "deletedAt", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "ProductFavorite_deletedAt_createdAt_idx" ON "ProductFavorite"("deletedAt", "createdAt");
CREATE INDEX IF NOT EXISTS "ProductFavorite_clientId_deletedAt_createdAt_idx" ON "ProductFavorite"("clientId", "deletedAt", "createdAt");
CREATE INDEX IF NOT EXISTS "ClientAddress_clientId_deletedAt_isDefault_createdAt_idx" ON "ClientAddress"("clientId", "deletedAt", "isDefault", "createdAt");
CREATE INDEX IF NOT EXISTS "ProductColor_productId_deletedAt_createdAt_idx" ON "ProductColor"("productId", "deletedAt", "createdAt");
CREATE INDEX IF NOT EXISTS "ProductVariant_productColorId_deletedAt_price_idx" ON "ProductVariant"("productColorId", "deletedAt", "price");
CREATE INDEX IF NOT EXISTS "Review_productId_deletedAt_createdAt_idx" ON "Review"("productId", "deletedAt", "createdAt");
CREATE INDEX IF NOT EXISTS "Review_deletedAt_createdAt_idx" ON "Review"("deletedAt", "createdAt");
CREATE INDEX IF NOT EXISTS "CartItem_deletedAt_productVariantId_idx" ON "CartItem"("deletedAt", "productVariantId");
CREATE INDEX IF NOT EXISTS "CartItem_cartId_createdAt_idx" ON "CartItem"("cartId", "createdAt");
CREATE INDEX IF NOT EXISTS "CartItem_cartId_deletedAt_createdAt_idx" ON "CartItem"("cartId", "deletedAt", "createdAt");
CREATE INDEX IF NOT EXISTS "Order_clientId_createdAt_idx" ON "Order"("clientId", "createdAt");
CREATE INDEX IF NOT EXISTS "Order_status_createdAt_idx" ON "Order"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "Order_status_createdAt_clientId_idx" ON "Order"("status", "createdAt", "clientId");
CREATE INDEX IF NOT EXISTS "Payment_status_createdAt_idx" ON "Payment"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "Payment_createdAt_idx" ON "Payment"("createdAt");
CREATE INDEX IF NOT EXISTS "OrderStatusHistory_employeeId_orderId_idx" ON "OrderStatusHistory"("employeeId", "orderId");
CREATE INDEX IF NOT EXISTS "EmployeeSalaryHistory_employeeId_effectiveDate_idx" ON "EmployeeSalaryHistory"("employeeId", "effectiveDate");
CREATE INDEX IF NOT EXISTS "EmployeePayroll_month_year_status_idx" ON "EmployeePayroll"("month", "year", "status");
CREATE INDEX IF NOT EXISTS "VendorOrder_orderId_vendorId_idx" ON "VendorOrder"("orderId", "vendorId");
CREATE INDEX IF NOT EXISTS "VendorOrder_vendorId_createdAt_idx" ON "VendorOrder"("vendorId", "createdAt");
CREATE INDEX IF NOT EXISTS "VendorOrder_vendorId_status_idx" ON "VendorOrder"("vendorId", "status");
CREATE INDEX IF NOT EXISTS "Shipment_createdAt_idx" ON "Shipment"("createdAt");
CREATE INDEX IF NOT EXISTS "Shipment_carrierId_createdAt_idx" ON "Shipment"("carrierId", "createdAt");
CREATE INDEX IF NOT EXISTS "Shipment_carrierId_orderId_idx" ON "Shipment"("carrierId", "orderId");
CREATE INDEX IF NOT EXISTS "Shipment_carrierId_status_createdAt_idx" ON "Shipment"("carrierId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "Shipment_status_createdAt_idx" ON "Shipment"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "ShipmentEvent_shipmentId_createdAt_idx" ON "ShipmentEvent"("shipmentId", "createdAt");

-- Partial expression index for vendor survey status inside Notification.data JSON
CREATE INDEX IF NOT EXISTS "Notification_surveyId_vendorId_status_idx"
  ON "Notification" ("surveyId", "vendorId", ((data->>'status')))
  WHERE "vendorId" IS NOT NULL;

-- Trigram GIN indexes to accelerate leading-wildcard ILIKE '%...%' search queries
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS "Order_orderCode_trgm_idx" ON "Order" USING GIN ("orderCode" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Order_receiverName_trgm_idx" ON "Order" USING GIN ("receiverName" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Order_receiverPhone_trgm_idx" ON "Order" USING GIN ("receiverPhone" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "OrderDetail_productName_trgm_idx" ON "OrderDetail" USING GIN ("productName" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Shipment_trackingNumber_trgm_idx" ON "Shipment" USING GIN ("trackingNumber" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Shipment_receiverName_trgm_idx" ON "Shipment" USING GIN ("receiverName" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Shipment_receiverPhone_trgm_idx" ON "Shipment" USING GIN ("receiverPhone" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "VendorOrder_vendorOrderCode_trgm_idx" ON "VendorOrder" USING GIN ("vendorOrderCode" gin_trgm_ops);
