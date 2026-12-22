CREATE TABLE "processed_messages" (
	"user_id" uuid NOT NULL,
	"job" text NOT NULL,
	"message_id" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "processed_messages_user_id_job_message_id_pk" PRIMARY KEY("user_id","job","message_id")
);
--> statement-breakpoint
ALTER TABLE "processed_messages" ADD CONSTRAINT "processed_messages_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;