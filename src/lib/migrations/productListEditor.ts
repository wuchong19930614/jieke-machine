import { randomBytes } from 'node:crypto'

import { type MigrateUpArgs, sql } from '@payloadcms/db-sqlite'

import { normalizeSpecTable, publicRows } from '../specTable'

type Db = Pick<MigrateUpArgs['db'], 'all' | 'run'>
type Value = string | number | null
type Row = Record<string, Value>
type ProductRow = { id: number; version: boolean; row: Row }
const clean = (value: Value) => typeof value === 'string' ? value.trim() : ''

async function insert(db: Db, table: string, values: Row) {
  const columns = Object.keys(values).map((key) => sql.identifier(key))
  const parameters = Object.values(values).map((value) => sql`${value ?? null}`)
  const [result] = await db.all<{ id: number | string }>(sql`
    INSERT INTO ${sql.identifier(table)} (${sql.join(columns, sql`, `)})
    VALUES (${sql.join(parameters, sql`, `)}) RETURNING id
  `)
  if (!result) throw new Error(`Failed to migrate ${table}`)
  return result.id
}

function versionValues(row: Row) {
  return Object.fromEntries(Object.entries(row)
    .filter(([key]) => key.startsWith('version_'))
    .map(([key, value]) => [key.slice(8), value]))
}

function specTable(value: Value) {
  try {
    return normalizeSpecTable(typeof value === 'string' ? JSON.parse(value) : null)
  } catch {
    return normalizeSpecTable(null)
  }
}

async function copyCards(db: Db, destination: string, parent: number, products: ProductRow[], version: boolean) {
  const key = version ? '_uuid' : 'id'
  const newId = () => randomBytes(12).toString('hex')
  for (const [index, product] of products.entries()) {
    const source = product.version ? '_products_v_version' : 'products'
    const { row } = product
    const readRows = (suffix: string) => db.all<Row>(sql`
      SELECT * FROM ${sql.identifier(source + suffix)} WHERE _parent_id = ${row.id} ORDER BY _order, id
    `)
    const customImage = row.standalone_card_image_id != null
    const ratio = row[customImage ? 'standalone_card_image_ratio' : 'list_image_ratio']
    const fit = row[customImage ? 'standalone_card_image_fit' : 'list_image_fit']
    const title = clean(row.standalone_card_title)
    const summary = clean(row.standalone_card_summary)
    const values: Row = {
      _order: index + 1,
      _parent_id: parent,
      [key]: newId(),
      product_id: product.id,
      title: title || row.name,
      title_style: title ? row.standalone_card_title_style : row.name_style,
      summary: summary || row.list_summary,
      summary_style: summary ? row.standalone_card_summary_style : row.list_summary_style,
      image_id: customImage ? row.standalone_card_image_id : row.list_image_id,
      image_ratio: customImage ? (!ratio || ratio === 'default' ? 'original' : ratio)
        : row.category === 'standalone-machine' ? (ratio ?? 'original') : 'default',
      image_ratio_custom: customImage ? row.standalone_card_image_ratio_custom : row.list_image_ratio_custom,
      image_fit: customImage && (!fit || fit === 'default') ? 'contain' : fit,
    }
    for (const label of ['details_label', 'inquiry_label', 'whatsapp_label']) {
      values[label] = row['standalone_card_' + label]
      values[label + '_style'] = row['standalone_card_' + label + '_style']
    }
    for (const field of ['type', 'product_id', 'case_study_id', 'page', 'url', 'new_tab']) {
      values['image_link_' + field] = row['list_link_' + field]
    }
    const cardId = await insert(db, destination, values)

    const preferredSpecs = (await readRows('_standalone_card_specs')).filter(({ label, value }) => clean(label) && clean(value))
    const table = specTable(row.spec_table)
    const specs: Row[] = preferredSpecs.length ? preferredSpecs : publicRows(table).filter(({ label }) => label).slice(0, 3)
      .map(({ label, values }) => ({ label, value: [...new Set(table.models.map(({ id }) => values[id]).filter(Boolean))].join(' / ') }))
    const preferredMaterials = (await readRows('_standalone_card_materials')).filter(({ label }) => clean(label))
    const applications = new Map<string, Row>()
    if (!preferredMaterials.length) {
      for (const { name, name_style, visible } of await readRows('_applications')) {
        const label = clean(name)
        if (visible !== 0 && label && !applications.has(label)) applications.set(label, { label, label_style: name_style })
      }
    }
    const materials = preferredMaterials.length ? preferredMaterials : [...applications.values()]

    for (const [suffix, entries] of [['specs', specs], ['materials', materials]] as const) {
      for (const [position, entry] of entries.entries()) {
        await insert(db, destination + '_' + suffix, {
          _order: position + 1,
          _parent_id: cardId,
          [key]: newId(),
          label: entry.label,
          label_style: entry.label_style,
          ...(suffix === 'specs' ? { value: entry.value, value_style: entry.value_style } : {}),
        })
      }
    }
  }
}

async function copyTexts(db: Db, table: string, id: Value, version: boolean, ui: Row | undefined) {
  if (!ui) return
  const prefix = version ? 'version_' : ''
  const fields = ['view_details', 'view_details_hidden', 'view_details_style', 'empty_text', 'empty_text_style', 'empty_button', 'empty_button_style']
  const changes = fields.map((key) => {
    const value = ui['product_list_' + key]
    // The legacy card rendered this exact default as "Learn More".
    const migrated = key === 'view_details' && value === 'View Details →' ? 'Learn More' : value
    return sql`${sql.identifier(prefix + 'list_texts_' + key)} = ${migrated ?? null}`
  })
  await db.run(sql`UPDATE ${sql.identifier(table)} SET ${sql.join(changes, sql`, `)} WHERE id = ${id}`)
}

export async function backfillProductList(db: Db) {
  const live = (await db.all<Row>(sql`SELECT * FROM products WHERE _status IS NULL OR _status = 'published' ORDER BY _order, id`))
    .map((row): ProductRow => ({ id: Number(row.id), version: false, row }))
  const draftRows = await db.all<Row>(sql`
    SELECT v.* FROM _products_v v JOIN products p ON p.id = v.parent_id
    WHERE v.latest = 1 AND v.version__status = 'draft' ORDER BY v.version__order, v.id
  `)
  const draft = new Map(live.map((product) => [product.id, product]))
  for (const row of draftRows) {
    const id = Number(row.parent_id)
    draft.set(id, { id, version: true, row: { ...versionValues(row), id: row.id } })
  }

  const [liveUi] = await db.all<Row>(sql`SELECT * FROM ui_texts WHERE _status IS NULL OR _status = 'published' ORDER BY id LIMIT 1`)
  const [draftUi] = await db.all<Row>(sql`SELECT * FROM _ui_texts_v WHERE latest = 1 AND version__status = 'draft' ORDER BY id DESC LIMIT 1`)
  let [page] = await db.all<Row>(sql`SELECT * FROM products_page ORDER BY id LIMIT 1`)
  if (!page && live.length) {
    const [created] = await db.all<Row>(sql`INSERT INTO products_page (_status) VALUES ('published') RETURNING *`)
    if (!created) throw new Error('Failed to create the product list page')
    page = created
  }
  if (page) {
    await copyCards(db, 'products_page_cards', Number(page.id), live, false)
    await copyTexts(db, 'products_page', page.id, false, liveUi)
  }

  const versions = await db.all<Row>(sql`SELECT * FROM _products_page_v ORDER BY id`)
  const latest = versions.find((row) => row.latest === 1)
  if ((draftRows.length || draftUi) && latest?.version__status !== 'draft') {
    // A separate draft carries unpublished legacy edits without altering the published revision.
    const source = latest
      ? Object.fromEntries(Object.entries(latest).filter(([key]) => key.startsWith('version_')))
      : Object.fromEntries(Object.entries(page ?? {}).filter(([key]) => key !== 'id').map(([key, value]) => ['version_' + key, value]))
    if (latest) await db.run(sql`UPDATE _products_page_v SET latest = 0 WHERE id = ${latest.id}`)
    const draftId = await insert(db, '_products_page_v', { ...source, version__status: 'draft', latest: 1 })
    await db.run(sql`INSERT INTO _product_list_editor_backfill (draft_id, previous_id) VALUES (${draftId}, ${latest?.id ?? null})`)
    versions.push({ id: draftId, version__status: 'draft', latest: 1 })
  }

  for (const version of versions) {
    const pending = version.latest === 1 && version.version__status === 'draft'
    await copyCards(db, '_products_page_v_version_cards', Number(version.id), pending ? [...draft.values()] : live, true)
    await copyTexts(db, '_products_page_v', version.id, true, pending && draftUi ? versionValues(draftUi) : liveUi)
  }
}

export async function restoreProductListDraft(db: Db) {
  const [mark] = await db.all<Row>(sql`SELECT draft_id, previous_id FROM _product_list_editor_backfill WHERE draft_id IS NOT NULL LIMIT 1`)
  if (!mark) return
  const [copy] = await db.all<Row>(sql`SELECT latest, version__status FROM _products_page_v WHERE id = ${mark.draft_id}`)
  if (copy?.latest === 1 && copy.version__status === 'draft') {
    await db.run(sql`DELETE FROM _products_page_v WHERE id = ${mark.draft_id}`)
    await db.run(sql`UPDATE _products_page_v SET latest = 1 WHERE id = ${mark.previous_id}`)
  }
}
