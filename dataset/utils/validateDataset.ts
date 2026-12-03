/**
 * Generates validate.sql — a set of PostgreSQL queries that verify
 * the integrity and consistency of the seeded data.
 */
export function generateValidationSql(): string {
  return `-- ============================================================
-- MIVA Dataset Validation Queries
-- Run these in pgAdmin 4 after importing seed.sql
-- ============================================================

-- 1. Accounts by role table
SELECT 'admin' AS role, COUNT(*) AS count FROM "Admin" WHERE "deletedAt" IS NULL
UNION ALL SELECT 'employee', COUNT(*) FROM "Employee" WHERE "deletedAt" IS NULL
UNION ALL SELECT 'vendor', COUNT(*) FROM "Vendor" WHERE "deletedAt" IS NULL
UNION ALL SELECT 'client', COUNT(*) FROM "Client" WHERE "deletedAt" IS NULL;

-- 2. Products by category
SELECT c."name" AS category, COUNT(p."id") AS products
FROM "Category" c LEFT JOIN "Product" p ON p."categoryId" = c."id" AND p."deletedAt" IS NULL
WHERE c."deletedAt" IS NULL GROUP BY c."name" ORDER BY products DESC;

-- 3. Products by vendor
SELECT v."storeName" AS vendor, COUNT(p."id") AS products
FROM "Vendor" v LEFT JOIN "Product" p ON p."vendorId" = v."id" AND p."deletedAt" IS NULL
WHERE v."deletedAt" IS NULL GROUP BY v."storeName" ORDER BY products DESC;

-- 4. Product colors count
SELECT COUNT(*) AS total_colors FROM "ProductColor" WHERE "deletedAt" IS NULL;

-- 5. Product variants count
SELECT COUNT(*) AS total_variants FROM "ProductVariant" WHERE "deletedAt" IS NULL;

-- 6. Orders by status
SELECT "status", COUNT(*) AS count FROM "Order" GROUP BY "status" ORDER BY count DESC;

-- 7. Order totals (should all be positive)
SELECT COUNT(*) AS negative_totals FROM "Order" WHERE "totalAmount" < 0;

-- 8. Voucher relationships
SELECT v."code", v."scope", COUNT(vd."id") AS linked_products
FROM "Voucher" v LEFT JOIN "VoucherDetail" vd ON vd."voucherId" = v."id" AND vd."productId" IS NOT NULL
WHERE v."deletedAt" IS NULL GROUP BY v."code", v."scope" ORDER BY v."scope", v."code";

-- 9. Review relationships (should all reference completed orders)
SELECT r."id" AS review_id, o."status" AS order_status
FROM "Review" r
JOIN "OrderDetail" od ON od."id" = r."orderDetailId"
JOIN "Order" o ON o."id" = od."orderId"
WHERE o."status" != 'completed';

-- 10. Duplicate emails across account tables (should return 0)
SELECT email, COUNT(*) FROM (
  SELECT "email" FROM "Admin"
  UNION ALL SELECT "email" FROM "Employee"
  UNION ALL SELECT "email" FROM "Vendor"
  UNION ALL SELECT "email" FROM "Client"
) AS all_accounts GROUP BY email HAVING COUNT(*) > 1;

-- 11. Duplicate product slugs (should return 0)
SELECT "slug", COUNT(*) FROM "Product" GROUP BY "slug" HAVING COUNT(*) > 1;

-- 12. Duplicate category slugs (should return 0)
SELECT "slug", COUNT(*) FROM "Category" GROUP BY "slug" HAVING COUNT(*) > 1;

-- 13. Duplicate voucher codes (should return 0)
SELECT "code", COUNT(*) FROM "Voucher" GROUP BY "code" HAVING COUNT(*) > 1;

-- 14. Invalid foreign keys — Products referencing non-existent categories
SELECT p."id" FROM "Product" p LEFT JOIN "Category" c ON c."id" = p."categoryId" WHERE c."id" IS NULL;

-- 15. Invalid foreign keys — ProductColors referencing non-existent products
SELECT pc."id" FROM "ProductColor" pc LEFT JOIN "Product" p ON p."id" = pc."productId" WHERE p."id" IS NULL;

-- 16. Invalid foreign keys — ProductVariants referencing non-existent colors
SELECT pv."id" FROM "ProductVariant" pv LEFT JOIN "ProductColor" pc ON pc."id" = pv."productColorId" WHERE pc."id" IS NULL;

-- 17. Invalid foreign keys — Orders referencing non-existent clients
SELECT o."id" FROM "Order" o LEFT JOIN "Client" c ON c."id" = o."clientId" WHERE c."id" IS NULL;

-- 18. Invalid stock (negative values — should return 0)
SELECT COUNT(*) AS negative_stock FROM "ProductVariant" WHERE "stock" < 0;

-- 19. Invalid prices (non-positive — should return 0)
SELECT COUNT(*) AS bad_prices FROM "ProductVariant" WHERE "price" <= 0;

-- 20. Surveys by scope and audience
SELECT "scope", "audienceType", "status", COUNT(*) AS surveys FROM "Survey" WHERE "deletedAt" IS NULL GROUP BY "scope", "audienceType", "status" ORDER BY "scope", "audienceType";

-- 21. Survey Questions by Type
SELECT "type", COUNT(*) FROM "SurveyQuestion" GROUP BY "type";

-- 22. Survey Responses by Status
SELECT "status", COUNT(*) AS total_responses FROM "SurveyResponse" GROUP BY "status";

-- 23. Invalid Survey Responses (vendor_completed_buyers customer has no completed/shipping order from Vendor)
SELECT sr."id" AS response_id, sr."clientId" AS customer_id, s."vendorId"
FROM "SurveyResponse" sr
JOIN "Survey" s ON s."id" = sr."surveyId"
WHERE s."audienceType" = 'vendor_completed_buyers'
  AND NOT EXISTS (
    SELECT 1 FROM "Order" o
    JOIN "OrderDetail" od ON od."orderId" = o."id"
    JOIN "ProductVariant" pv ON pv."id" = od."productVariantId"
    JOIN "ProductColor" pc ON pc."id" = pv."productColorId"
    JOIN "Product" p ON p."id" = pc."productId"
    WHERE o."clientId" = sr."clientId" AND p."vendorId" = s."vendorId" AND o."status" IN ('completed', 'shipping')
  );

-- 24. Invalid Survey Answers (Option doesn't belong to Question)
SELECT sa."id"
FROM "SurveyAnswer" sa
JOIN "SurveyOption" so ON so."id" = sa."optionId"
WHERE sa."optionId" IS NOT NULL AND so."questionId" != sa."questionId";

-- 25. Employees by status (active/inactive)
SELECT "status", COUNT(*) AS count FROM "Employee" WHERE "deletedAt" IS NULL GROUP BY "status" ORDER BY "status";

-- 26. Employees by department and position
SELECT "department", "position", COUNT(*) AS count
FROM "Employee" WHERE "deletedAt" IS NULL
GROUP BY "department", "position" ORDER BY "department", "position";

-- 27. Employees by employment type (full_time / part_time)
SELECT "employmentType", COUNT(*) AS count FROM "Employee" WHERE "deletedAt" IS NULL GROUP BY "employmentType";

-- 28. Duplicate employee codes or emails (should return 0)
SELECT "employeeCode", COUNT(*) FROM "Employee" GROUP BY "employeeCode" HAVING COUNT(*) > 1;
SELECT "email", COUNT(*) FROM "Employee" GROUP BY "email" HAVING COUNT(*) > 1;

-- 29. Invalid foreign keys — Employees referencing non-existent Admins (should return 0)
SELECT e."id" FROM "Employee" e LEFT JOIN "Admin" a ON a."id" = e."adminId" WHERE e."adminId" IS NOT NULL AND a."id" IS NULL;

-- 30. Summary report
SELECT 'Admins' AS entity, COUNT(*) AS count FROM "Admin"
UNION ALL SELECT 'Employees', COUNT(*) FROM "Employee"
UNION ALL SELECT 'Clients', COUNT(*) FROM "Client"
UNION ALL SELECT 'ClientAddresses', COUNT(*) FROM "ClientAddress"
UNION ALL SELECT 'Vendors', COUNT(*) FROM "Vendor"
UNION ALL SELECT 'Categories', COUNT(*) FROM "Category"
UNION ALL SELECT 'Products', COUNT(*) FROM "Product"
UNION ALL SELECT 'ProductColors', COUNT(*) FROM "ProductColor"
UNION ALL SELECT 'ProductVariants', COUNT(*) FROM "ProductVariant"
UNION ALL SELECT 'ProductFavorites', COUNT(*) FROM "ProductFavorite"
UNION ALL SELECT 'Vouchers', COUNT(*) FROM "Voucher"
UNION ALL SELECT 'VoucherDetails', COUNT(*) FROM "VoucherDetail"
UNION ALL SELECT 'Carts', COUNT(*) FROM "Cart"
UNION ALL SELECT 'CartItems', COUNT(*) FROM "CartItem"
UNION ALL SELECT 'Orders', COUNT(*) FROM "Order"
UNION ALL SELECT 'OrderDetails', COUNT(*) FROM "OrderDetail"
UNION ALL SELECT 'Payments', COUNT(*) FROM "Payment"
UNION ALL SELECT 'Shipments', COUNT(*) FROM "Shipment"
UNION ALL SELECT 'ShipmentEvents', COUNT(*) FROM "ShipmentEvent"
UNION ALL SELECT 'OrderStatusHistory', COUNT(*) FROM "OrderStatusHistory"
UNION ALL SELECT 'Reviews', COUNT(*) FROM "Review"
UNION ALL SELECT 'Surveys', COUNT(*) FROM "Survey"
UNION ALL SELECT 'SurveyQuestions', COUNT(*) FROM "SurveyQuestion"
UNION ALL SELECT 'SurveyOptions', COUNT(*) FROM "SurveyOption"
UNION ALL SELECT 'SurveyResponses', COUNT(*) FROM "SurveyResponse"
UNION ALL SELECT 'SurveyAnswers', COUNT(*) FROM "SurveyAnswer"
UNION ALL SELECT 'Notifications', COUNT(*) FROM "Notification"
ORDER BY entity;
`;
}
