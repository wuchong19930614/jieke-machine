import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createClient } from '@libsql/client'
import type { MigrateUpArgs } from '@payloadcms/db-sqlite'
import { drizzle } from 'drizzle-orm/libsql'
import { expect, it } from 'vitest'

import { migrations } from '@/migrations'

it('adds optional typography columns to current and versioned records without changing existing copy', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'jieke-editor-typography-'))
  const client = createClient({ url: 'file:' + join(directory, 'local.sqlite') })
  const args = { db: drizzle(client) } as unknown as MigrateUpArgs
  try {
    const at = migrations.findIndex(item => item.name.endsWith('_editor_typography'))
    expect(at).toBeGreaterThan(0)
    for (const migration of migrations.slice(0, at)) await migration.up(args)
    await client.executeMultiple([
      "INSERT INTO home_page (id,about_intro_summary) VALUES (1,'Existing published profile')",
      "INSERT INTO _home_page_v (id,version_about_intro_summary) VALUES (1,'Existing draft profile')",
      "INSERT INTO home_page_banners_slides (_order,_parent_id,id,description) VALUES (0,1,'s01','Published banner')",
      "INSERT INTO _home_page_v_version_banners_slides (_order,_parent_id,id,description) VALUES (0,1,1,'Draft banner')",
      "INSERT INTO products (id,name,home_card_title) VALUES (1,'Product fixture','Existing published card')",
      "INSERT INTO _products_v (id,parent_id,version_name,version_home_card_title) VALUES (1,1,'Product fixture','Existing draft card')",
      "INSERT INTO cases (id,title,country,customer_name,show_customer_name) VALUES (1,'Published case','CN','Fixture Internal',0)",
      "INSERT INTO _cases_v (id,parent_id,version_title,version_country,version_customer_name,version_show_customer_name) VALUES (1,1,'Draft case','BR','Fixture Draft Internal',0)",
    ].join(';'))
    // Scope is the expected editor contract, kept independent from the migration implementation.
    const homeFields = ['about_intro_summary', 'standalone_title', 'standalone_subtitle', 'guides_title',
      'guides_subtitle', 'guides_button_text', 'inquiry_whatsapp_text']
    const productFields = ['home_card_title', 'home_card_summary', 'home_card_process', 'home_card_application',
      'introduction', 'features', 'process_text', 'audience', 'project_support', 'spec_table',
      'section_texts_specs_model', 'section_texts_specs_swipe', 'section_texts_specs_empty', 'section_texts_brochure_meta']
    const caseFields = ['country', 'delivery_date', 'customer_requirements', 'solution', 'delivery_operation',
      'section_texts_customer', 'section_texts_country', 'section_texts_configuration', 'section_texts_capacity',
      'section_texts_delivery_date']
    const scope = [
      { table: 'home_page', prefix: '', fields: homeFields },
      { table: '_home_page_v', prefix: 'version_', fields: homeFields },
      { table: 'home_page_banners_slides', prefix: '', fields: ['description'] },
      { table: '_home_page_v_version_banners_slides', prefix: '', fields: ['description'] },
      { table: 'products', prefix: '', fields: productFields },
      { table: '_products_v', prefix: 'version_', fields: productFields },
      { table: 'cases', prefix: '', fields: caseFields },
      { table: '_cases_v', prefix: 'version_', fields: caseFields },
    ]
    const columns = await Promise.all(scope.map(async ({ table }) =>
      (await client.execute('PRAGMA table_info("' + table + '")')).rows.map(row => String(row.name))))
    const currentCopy = async () => Promise.all(scope.map(async ({ table }, index) => {
      const list = columns[index].map(column => '"' + column + '"').join(',')
      return (await client.execute('SELECT ' + list + ' FROM "' + table + '" LIMIT 1')).rows[0]
    }))
    const seeded = await currentCopy()

    const migration = migrations[at]
    await migration.up(args)
    expect(await currentCopy()).toEqual(seeded)
    const json = JSON.stringify({ size: 44, sizeMobile: 26, font: 'inter', color: '#124678', weight: 700 })
    for (const { table, fields, prefix } of scope) {
      const cols = new Set((await client.execute('PRAGMA table_info("' + table + '")')).rows.map(row => row.name))
      for (const field of fields) {
        const name = prefix + field + '_style'
        expect(cols.has(name), table + '.' + name).toBe(true)
        const query = 'SELECT "' + name + '" AS style FROM "' + table + '" LIMIT 1'
        expect((await client.execute(query)).rows[0].style).toBeNull()
        await client.execute({ sql: 'UPDATE "' + table + '" SET "' + name + '" = ?', args: [json] })
        expect((await client.execute(query)).rows[0].style).toBe(json)
      }
    }

    await migration.down(args as unknown as Parameters<typeof migration.down>[0])
    for (const { table, fields, prefix } of scope) {
      const cols = new Set((await client.execute('PRAGMA table_info("' + table + '")')).rows.map(row => row.name))
      for (const field of fields) expect(cols.has(prefix + field + '_style')).toBe(false)
    }
    expect(await currentCopy()).toEqual(seeded)
  } finally {
    client.close()
    await rm(directory, { recursive: true, force: true })
  }
}, 30000)
