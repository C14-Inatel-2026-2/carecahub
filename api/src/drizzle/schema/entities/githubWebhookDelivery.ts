import { bigint, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'

export const githubWebhookDeliveries = pgTable(
  'GitHubWebhookDelivery',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    deliveryId: text('delivery_id').notNull(),
    eventName: text('event_name').notNull(),
    action: text('action'),
    githubRepositoryId: bigint('github_repository_id', { mode: 'bigint' }),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    outcome: text('outcome'),
    installationId: bigint('installation_id', { mode: 'bigint' }),
    installationUpdatedAt: timestamp('installation_updated_at', { withTimezone: true }),
  },
  (table) => [uniqueIndex('GitHubWebhookDelivery_delivery_id_unique').on(table.deliveryId)],
)
