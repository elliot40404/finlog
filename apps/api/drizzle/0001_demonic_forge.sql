CREATE TABLE "cli_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_code" text NOT NULL,
	"user_id" uuid,
	"device_token_hash" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "cli_sessions_user_code_unique" UNIQUE("user_code"),
	CONSTRAINT "cli_sessions_device_token_hash_unique" UNIQUE("device_token_hash")
);
--> statement-breakpoint
ALTER TABLE "cli_sessions" ADD CONSTRAINT "cli_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;