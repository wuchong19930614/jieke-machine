import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-sqlite'

// Existing public content and styles stay unchanged; a null override inherits the current presentation.
const fields = [
  ['home_page', '_home_page_v', 'version_', [
    'about_intro_summary_style', 'standalone_title_style', 'standalone_subtitle_style',
    'guides_title_style', 'guides_subtitle_style', 'guides_button_text_style', 'inquiry_whatsapp_text_style',
  ]],
  ['home_page_banners_slides', '_home_page_v_version_banners_slides', '', ['description_style']],
  ['products', '_products_v', 'version_', [
    'home_card_title_style', 'home_card_summary_style', 'home_card_process_style', 'home_card_application_style',
    'introduction_style', 'features_style', 'process_text_style', 'audience_style', 'project_support_style',
    'spec_table_style', 'section_texts_specs_model_style', 'section_texts_specs_swipe_style',
    'section_texts_specs_empty_style', 'section_texts_brochure_meta_style',
  ]],
  ['cases', '_cases_v', 'version_', [
    'country_style', 'delivery_date_style', 'customer_requirements_style', 'solution_style',
    'delivery_operation_style', 'section_texts_customer_style', 'section_texts_country_style',
    'section_texts_configuration_style', 'section_texts_capacity_style', 'section_texts_delivery_date_style',
  ]],
] as const

const columns = fields.flatMap(([table, version, versionPrefix, names]) =>
  names.flatMap((name) => [[table, name], [version, versionPrefix + name]]))

export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const [table, name] of columns) {
    await db.run(sql.raw(`ALTER TABLE "${table}" ADD COLUMN "${name}" text`))
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  for (const [table, name] of [...columns].reverse()) {
    await db.run(sql.raw(`ALTER TABLE "${table}" DROP COLUMN "${name}"`))
  }
}
