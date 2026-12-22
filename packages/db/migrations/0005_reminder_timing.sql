ALTER TABLE "reminders" ADD COLUMN "urgent" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "reminders" ADD COLUMN "repeat" jsonb;--> statement-breakpoint
ALTER TABLE "reminders" ADD COLUMN "task_id" uuid;--> statement-breakpoint
ALTER TABLE "reminders" ADD COLUMN "done_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reminders_user_idx" ON "reminders" USING btree ("user_id","done_at");