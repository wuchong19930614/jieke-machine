import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-sqlite'

const tables = [
  ['home_page_processing_applications', 'home_page'],
  ['_home_page_v_version_processing_applications', '_home_page_v'],
] as const

export async function up({ db }: MigrateUpArgs) {
  for (const [name, parent] of tables) {
    const version = parent === '_home_page_v'
    await db.run(sql.raw(`CREATE TABLE "${name}" (
      _order integer NOT NULL,
      _parent_id integer NOT NULL REFERENCES "${parent}"(id) ON DELETE CASCADE,
      id ${version ? 'integer' : 'text'} PRIMARY KEY NOT NULL,
      ${version ? '_uuid text,' : ''}
      enabled integer DEFAULT 1, kind text, title text, summary text,
      asset_status text DEFAULT 'sample',
      asset_image_id integer REFERENCES media(id) ON DELETE SET NULL,
      asset_alt text, asset_replacement_note text
    )`))
    for (const column of ['_order', '_parent_id', 'asset_image_id']) {
      await db.run(sql.raw(`CREATE INDEX "${name}_${column}_idx" ON "${name}" ("${column}")`))
    }
  }
}

export async function down({ db }: MigrateDownArgs) {
  for (const [name] of tables) await db.run(sql.raw(`DROP TABLE "${name}"`))
}
