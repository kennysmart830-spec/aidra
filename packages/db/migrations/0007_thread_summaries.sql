CREATE TABLE "thread_summaries" (
	"user_id" uuid NOT NULL,
	"thread_id" text NOT NULL,
	"version" text NOT NULL,
	"summary" text,
	"asked_of_you" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "thread_summaries_user_id_thread_id_pk" PRIMARY KEY("user_id","thread_id")
);
--> statement-breakpoint
ALTER TABLE "thread_summaries" ADD CONSTRAINT "thread_summaries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;