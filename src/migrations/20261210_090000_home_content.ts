import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-sqlite'

const asset = (name: string, video = false) => [
  [name + '_status', "text DEFAULT 'sample'"],
  [name + '_image_id', 'integer REFERENCES media(id) ON DELETE SET NULL'],
  [name + '_alt', 'text'],
  [name + '_replacement_note', 'text'],
  ...(video ? [[name + '_video_url', 'text']] : []),
]

const texts = (...names: string[]) => names.map((name) => [name, 'text'])
const home = [
  ...texts('about_intro_summary', 'standalone_title', 'standalone_subtitle', 'guides_title', 'guides_subtitle', 'guides_button_text', 'inquiry_whatsapp_text'),
  ...['factory', 'machining', 'fabrication', 'assembly', 'configuration', 'inspection', 'testing'].flatMap((name) => asset(name)),
  ...['factory_video', 'support_video'].flatMap((name) => asset(name, true)),
]
const product = [
  ...texts('home_card_title', 'home_card_summary', 'home_card_process', 'home_card_application'),
  ['home_card_featured_machine', 'integer'],
  ...asset('home_card_asset'),
]
const tables: [string, string, string[][], string?][] = [
  ['home_page', '_home_page_v', home, 'version_'],
  ['products', '_products_v', product, 'version_'],
  ['cases', '_cases_v', asset('home_asset', true), 'version_'],
  ['site_settings', '_site_settings_v', texts('nav_labels_blog', 'nav_labels_blog_style'), 'version_'],
  ['home_page_banners_slides', '_home_page_v_version_banners_slides', [
    ...texts('description', 'replacement_note'), ['media_approved', 'integer'],
  ]],
  ['home_page_services_items', '_home_page_v_version_services_items', texts('description')],
  ['home_page_company_stats_stats', '_home_page_v_version_company_stats_stats', texts('source')],
]

const columns = tables.flatMap(([main, versions, fields, prefix = '']) =>
  fields.flatMap(([name, type]) => [
    { table: main, name, type },
    { table: versions, name: prefix + name, type },
  ]))

export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const { table, name, type } of columns) {
    await db.run(sql.raw(`ALTER TABLE "${table}" ADD COLUMN "${name}" ${type}`))
  }
  const title = 'Food Processing Machinery Manufacturer | Jetco Machinery'
  const description = 'Jetco Machinery manufactures food processing lines and standalone equipment. Explore our production lines and request a configuration for your project.'
  await db.run(sql`UPDATE home_page SET seo_seo_title = COALESCE(NULLIF(TRIM(seo_seo_title), ''), ${title}),
    seo_seo_description = COALESCE(NULLIF(TRIM(seo_seo_description), ''), ${description})`)
  await db.run(sql`UPDATE _home_page_v SET version_seo_seo_title = COALESCE(NULLIF(TRIM(version_seo_seo_title), ''), ${title}),
    version_seo_seo_description = COALESCE(NULLIF(TRIM(version_seo_seo_description), ''), ${description}) WHERE latest = 1`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // Retain valid SEO metadata in existing columns when reverting the added fields.
  for (const { table, name } of [...columns].reverse()) {
    await db.run(sql.raw(`ALTER TABLE "${table}" DROP COLUMN "${name}"`))
  }
}
