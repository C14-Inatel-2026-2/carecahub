CREATE TABLE "GitHubWebhookDelivery" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"delivery_id" text NOT NULL,
	"event_name" text NOT NULL,
	"action" text,
	"github_repository_id" bigint,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	"outcome" text
);
--> statement-breakpoint
ALTER TABLE "Repository" ADD COLUMN "github_repository_id" bigint;--> statement-breakpoint
ALTER TABLE "User" ADD COLUMN "github_user_id" bigint;--> statement-breakpoint
ALTER TABLE "User" ADD COLUMN "github_linked_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "GitHubWebhookDelivery_delivery_id_unique" ON "GitHubWebhookDelivery" USING btree ("delivery_id");--> statement-breakpoint
CREATE UNIQUE INDEX "Repository_github_repository_id_unique" ON "Repository" USING btree ("github_repository_id");--> statement-breakpoint
CREATE UNIQUE INDEX "User_github_user_id_unique" ON "User" USING btree ("github_user_id");