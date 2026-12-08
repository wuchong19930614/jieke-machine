import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-sqlite'

export async function up({ db }: MigrateUpArgs) {
  await db.run(sql`CREATE TABLE blog_editorial_receipts (
    actor_id INTEGER NOT NULL, action TEXT NOT NULL, request_key TEXT NOT NULL,
    fingerprint TEXT NOT NULL, result TEXT NOT NULL,
    PRIMARY KEY (actor_id, action, request_key)
  )`)
}

export async function down({ db }: MigrateDownArgs) {
  await db.run(sql`DROP TABLE blog_editorial_receipts`)
}
