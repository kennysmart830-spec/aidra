-- Before the rule below: if the same card is open more than once, keep the oldest
-- and mark the others "expired" (nothing is deleted).
UPDATE "needs_you" AS n SET "status" = 'expired', "resolved_at" = now()
WHERE n."status" = 'open' AND n."proposal" ? 'key' AND EXISTS (
  SELECT 1 FROM "needs_you" AS o
  WHERE o."user_id" = n."user_id" AND o."status" = 'open' AND o."proposal"->>'key' = n."proposal"->>'key'
    AND (o."created_at", o."id") < (n."created_at", n."id")
);--> statement-breakpoint
CREATE UNIQUE INDEX "needs_you_open_key_idx" ON "needs_you" USING btree ("user_id",("proposal"->>'key')) WHERE "needs_you"."status" = 'open' and "needs_you"."proposal" ? 'key';