import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const blogEditorialReceipts = sqliteTable('blog_editorial_receipts', {
  actorId: integer('actor_id').notNull(),
  action: text('action').notNull(),
  requestKey: text('request_key').notNull(),
  fingerprint: text('fingerprint').notNull(),
  result: text('result').notNull(),
}, (table) => [primaryKey({ columns: [table.actorId, table.action, table.requestKey] })])
