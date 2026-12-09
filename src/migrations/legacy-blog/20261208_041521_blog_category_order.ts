import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-sqlite'

const tables = ['blog_posts', 'blog_slug_claims'] as const
const operations = ['INSERT', 'UPDATE'] as const

export async function up({ db }: MigrateUpArgs) {
  await db.run(sql`ALTER TABLE blog_categories ADD sort_order numeric DEFAULT 0`)
  for (const table of tables) {
    for (const operation of operations) {
      await db.run(sql.raw(`CREATE TRIGGER ${table}_slug_${operation.toLowerCase()}
        BEFORE ${operation} ON ${table}
        WHEN NEW.slug IS NULL OR length(NEW.slug) = 0 OR NEW.slug = 'category'
          OR NEW.slug GLOB '*[^a-z0-9-]*' OR NEW.slug LIKE '-%' OR NEW.slug LIKE '%-' OR NEW.slug LIKE '%--%'
        BEGIN SELECT RAISE(ABORT, 'Invalid normalized blog slug'); END`))
    }
  }
}

export async function down({ db }: MigrateDownArgs) {
  for (const table of tables) {
    for (const operation of operations) await db.run(sql.raw(`DROP TRIGGER ${table}_slug_${operation.toLowerCase()}`))
  }
  await db.run(sql`ALTER TABLE blog_categories DROP COLUMN sort_order`)
}
