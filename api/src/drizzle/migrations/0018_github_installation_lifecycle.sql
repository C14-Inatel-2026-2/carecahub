ALTER TABLE "GitHubWebhookDelivery" ADD COLUMN "installation_id" bigint;--> statement-breakpoint
ALTER TABLE "GitHubWebhookDelivery" ADD COLUMN "installation_updated_at" timestamp with time zone;