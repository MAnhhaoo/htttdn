-- Add explicit batchCode column & index to Order for deterministic multi-vendor batch grouping
ALTER TABLE "Order" ADD COLUMN "batchCode" VARCHAR(64);

CREATE INDEX "Order_batchCode_idx" ON "Order"("batchCode");

-- Backfill batchCode deterministically for historical orders placed in the same checkout batch
WITH ordered AS (
  SELECT
    "id",
    "clientId",
    LOWER(BTRIM(COALESCE("shippingAddress", ''))) AS addr_key,
    "createdAt",
    CASE
      WHEN LAG("createdAt") OVER (
        PARTITION BY "clientId", LOWER(BTRIM(COALESCE("shippingAddress", '')))
        ORDER BY "createdAt" ASC, "id" ASC
      ) IS NULL
      OR EXTRACT(EPOCH FROM ("createdAt" - LAG("createdAt") OVER (
        PARTITION BY "clientId", LOWER(BTRIM(COALESCE("shippingAddress", '')))
        ORDER BY "createdAt" ASC, "id" ASC
      ))) > 60
      THEN 1
      ELSE 0
    END AS is_new_batch
  FROM "Order"
),
grouped AS (
  SELECT
    "id",
    "clientId",
    addr_key,
    SUM(is_new_batch) OVER (
      PARTITION BY "clientId", addr_key
      ORDER BY "createdAt" ASC, "id" ASC
    ) AS batch_seq
  FROM ordered
),
batch_codes AS (
  SELECT
    g."id",
    'BATCH-HIST-' || UPPER(SUBSTRING(MD5(g."clientId"::text || '|' || g.addr_key || '|' || g.batch_seq::text), 1, 12)) AS computed_code
  FROM grouped g
)
UPDATE "Order" o
SET "batchCode" = bc.computed_code
FROM batch_codes bc
WHERE o."id" = bc."id" AND o."batchCode" IS NULL;
