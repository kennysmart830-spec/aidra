ALTER TABLE "connected_accounts" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "connected_accounts" CASCADE;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "is_primary" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "phone" text;--> statement-breakpoint
CREATE UNIQUE INDEX "devices_one_primary_per_user" ON "devices" USING btree ("user_id") WHERE "devices"."is_primary";--> statement-breakpoint
DROP TYPE "public"."provider";