import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

import { backfillProductList, restoreProductListDraft } from '../lib/migrations/productListEditor'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`products_page_cards_specs\` (
    \`_order\` integer NOT NULL,
    \`_parent_id\` text NOT NULL,
    \`id\` text PRIMARY KEY NOT NULL,
    \`label\` text,
    \`label_style\` text,
    \`value\` text,
    \`value_style\` text,
    FOREIGN KEY (\`_parent_id\`) REFERENCES \`products_page_cards\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`products_page_cards_specs_order_idx\` ON \`products_page_cards_specs\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`products_page_cards_specs_parent_id_idx\` ON \`products_page_cards_specs\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`products_page_cards_materials\` (
    \`_order\` integer NOT NULL,
    \`_parent_id\` text NOT NULL,
    \`id\` text PRIMARY KEY NOT NULL,
    \`label\` text,
    \`label_style\` text,
    FOREIGN KEY (\`_parent_id\`) REFERENCES \`products_page_cards\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`products_page_cards_materials_order_idx\` ON \`products_page_cards_materials\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`products_page_cards_materials_parent_id_idx\` ON \`products_page_cards_materials\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`products_page_cards\` (
    \`_order\` integer NOT NULL,
    \`_parent_id\` integer NOT NULL,
    \`id\` text PRIMARY KEY NOT NULL,
    \`product_id\` integer,
    \`title\` text,
    \`title_style\` text,
    \`summary\` text,
    \`summary_style\` text,
    \`image_id\` integer,
    \`image_ratio\` text DEFAULT 'default',
    \`image_ratio_custom\` text,
    \`image_fit\` text DEFAULT 'default',
    \`details_label\` text,
    \`details_label_style\` text,
    \`inquiry_label\` text,
    \`inquiry_label_style\` text,
    \`whatsapp_label\` text,
    \`whatsapp_label_style\` text,
    \`image_link_type\` text DEFAULT 'default',
    \`image_link_product_id\` integer,
    \`image_link_case_study_id\` integer,
    \`image_link_page\` text,
    \`image_link_url\` text,
    \`image_link_new_tab\` integer,
    FOREIGN KEY (\`product_id\`) REFERENCES \`products\`(\`id\`) ON UPDATE no action ON DELETE set null,
    FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
    FOREIGN KEY (\`image_link_product_id\`) REFERENCES \`products\`(\`id\`) ON UPDATE no action ON DELETE set null,
    FOREIGN KEY (\`image_link_case_study_id\`) REFERENCES \`cases\`(\`id\`) ON UPDATE no action ON DELETE set null,
    FOREIGN KEY (\`_parent_id\`) REFERENCES \`products_page\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`products_page_cards_order_idx\` ON \`products_page_cards\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`products_page_cards_parent_id_idx\` ON \`products_page_cards\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`products_page_cards_product_idx\` ON \`products_page_cards\` (\`product_id\`);`)
  await db.run(sql`CREATE INDEX \`products_page_cards_image_idx\` ON \`products_page_cards\` (\`image_id\`);`)
  await db.run(sql`CREATE INDEX \`products_page_cards_image_link_image_link_product_idx\` ON \`products_page_cards\` (\`image_link_product_id\`);`)
  await db.run(sql`CREATE INDEX \`products_page_cards_image_link_image_link_case_study_idx\` ON \`products_page_cards\` (\`image_link_case_study_id\`);`)
  await db.run(sql`CREATE TABLE \`_products_page_v_version_cards_specs\` (
    \`_order\` integer NOT NULL,
    \`_parent_id\` integer NOT NULL,
    \`id\` integer PRIMARY KEY NOT NULL,
    \`label\` text,
    \`label_style\` text,
    \`value\` text,
    \`value_style\` text,
    \`_uuid\` text,
    FOREIGN KEY (\`_parent_id\`) REFERENCES \`_products_page_v_version_cards\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_products_page_v_version_cards_specs_order_idx\` ON \`_products_page_v_version_cards_specs\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_products_page_v_version_cards_specs_parent_id_idx\` ON \`_products_page_v_version_cards_specs\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`_products_page_v_version_cards_materials\` (
    \`_order\` integer NOT NULL,
    \`_parent_id\` integer NOT NULL,
    \`id\` integer PRIMARY KEY NOT NULL,
    \`label\` text,
    \`label_style\` text,
    \`_uuid\` text,
    FOREIGN KEY (\`_parent_id\`) REFERENCES \`_products_page_v_version_cards\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_products_page_v_version_cards_materials_order_idx\` ON \`_products_page_v_version_cards_materials\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_products_page_v_version_cards_materials_parent_id_idx\` ON \`_products_page_v_version_cards_materials\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`_products_page_v_version_cards\` (
    \`_order\` integer NOT NULL,
    \`_parent_id\` integer NOT NULL,
    \`id\` integer PRIMARY KEY NOT NULL,
    \`product_id\` integer,
    \`title\` text,
    \`title_style\` text,
    \`summary\` text,
    \`summary_style\` text,
    \`image_id\` integer,
    \`image_ratio\` text DEFAULT 'default',
    \`image_ratio_custom\` text,
    \`image_fit\` text DEFAULT 'default',
    \`details_label\` text,
    \`details_label_style\` text,
    \`inquiry_label\` text,
    \`inquiry_label_style\` text,
    \`whatsapp_label\` text,
    \`whatsapp_label_style\` text,
    \`image_link_type\` text DEFAULT 'default',
    \`image_link_product_id\` integer,
    \`image_link_case_study_id\` integer,
    \`image_link_page\` text,
    \`image_link_url\` text,
    \`image_link_new_tab\` integer,
    \`_uuid\` text,
    FOREIGN KEY (\`product_id\`) REFERENCES \`products\`(\`id\`) ON UPDATE no action ON DELETE set null,
    FOREIGN KEY (\`image_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
    FOREIGN KEY (\`image_link_product_id\`) REFERENCES \`products\`(\`id\`) ON UPDATE no action ON DELETE set null,
    FOREIGN KEY (\`image_link_case_study_id\`) REFERENCES \`cases\`(\`id\`) ON UPDATE no action ON DELETE set null,
    FOREIGN KEY (\`_parent_id\`) REFERENCES \`_products_page_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`_products_page_v_version_cards_order_idx\` ON \`_products_page_v_version_cards\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`_products_page_v_version_cards_parent_id_idx\` ON \`_products_page_v_version_cards\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_products_page_v_version_cards_product_idx\` ON \`_products_page_v_version_cards\` (\`product_id\`);`)
  await db.run(sql`CREATE INDEX \`_products_page_v_version_cards_image_idx\` ON \`_products_page_v_version_cards\` (\`image_id\`);`)
  await db.run(sql`CREATE INDEX \`_products_page_v_version_cards_image_link_image_link_pro_idx\` ON \`_products_page_v_version_cards\` (\`image_link_product_id\`);`)
  await db.run(sql`CREATE INDEX \`_products_page_v_version_cards_image_link_image_link_cas_idx\` ON \`_products_page_v_version_cards\` (\`image_link_case_study_id\`);`)
  await db.run(sql`ALTER TABLE \`products_page\` ADD \`list_texts_production_lines\` text;`)
  await db.run(sql`ALTER TABLE \`products_page\` ADD \`list_texts_production_lines_style\` text;`)
  await db.run(sql`ALTER TABLE \`products_page\` ADD \`list_texts_standalone_machines\` text;`)
  await db.run(sql`ALTER TABLE \`products_page\` ADD \`list_texts_standalone_machines_style\` text;`)
  await db.run(sql`ALTER TABLE \`products_page\` ADD \`list_texts_inquiry\` text;`)
  await db.run(sql`ALTER TABLE \`products_page\` ADD \`list_texts_inquiry_style\` text;`)
  await db.run(sql`ALTER TABLE \`products_page\` ADD \`list_texts_whatsapp\` text;`)
  await db.run(sql`ALTER TABLE \`products_page\` ADD \`list_texts_whatsapp_style\` text;`)
  await db.run(sql`ALTER TABLE \`products_page\` ADD \`list_texts_view_details\` text;`)
  await db.run(sql`ALTER TABLE \`products_page\` ADD \`list_texts_view_details_hidden\` integer DEFAULT false;`)
  await db.run(sql`ALTER TABLE \`products_page\` ADD \`list_texts_view_details_style\` text;`)
  await db.run(sql`ALTER TABLE \`products_page\` ADD \`list_texts_empty_text\` text;`)
  await db.run(sql`ALTER TABLE \`products_page\` ADD \`list_texts_empty_text_style\` text;`)
  await db.run(sql`ALTER TABLE \`products_page\` ADD \`list_texts_empty_button\` text;`)
  await db.run(sql`ALTER TABLE \`products_page\` ADD \`list_texts_empty_button_style\` text;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` ADD \`version_list_texts_production_lines\` text;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` ADD \`version_list_texts_production_lines_style\` text;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` ADD \`version_list_texts_standalone_machines\` text;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` ADD \`version_list_texts_standalone_machines_style\` text;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` ADD \`version_list_texts_inquiry\` text;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` ADD \`version_list_texts_inquiry_style\` text;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` ADD \`version_list_texts_whatsapp\` text;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` ADD \`version_list_texts_whatsapp_style\` text;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` ADD \`version_list_texts_view_details\` text;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` ADD \`version_list_texts_view_details_hidden\` integer DEFAULT false;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` ADD \`version_list_texts_view_details_style\` text;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` ADD \`version_list_texts_empty_text\` text;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` ADD \`version_list_texts_empty_text_style\` text;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` ADD \`version_list_texts_empty_button\` text;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` ADD \`version_list_texts_empty_button_style\` text;`)
  await db.run(sql`CREATE TABLE _product_list_editor_backfill (draft_id integer, previous_id integer)`)
  await backfillProductList(db)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await restoreProductListDraft(db)
  await db.run(sql`DROP TABLE _product_list_editor_backfill`)
  await db.run(sql`DROP TABLE \`products_page_cards_specs\`;`)
  await db.run(sql`DROP TABLE \`products_page_cards_materials\`;`)
  await db.run(sql`DROP TABLE \`products_page_cards\`;`)
  await db.run(sql`DROP TABLE \`_products_page_v_version_cards_specs\`;`)
  await db.run(sql`DROP TABLE \`_products_page_v_version_cards_materials\`;`)
  await db.run(sql`DROP TABLE \`_products_page_v_version_cards\`;`)
  await db.run(sql`ALTER TABLE \`products_page\` DROP COLUMN \`list_texts_production_lines\`;`)
  await db.run(sql`ALTER TABLE \`products_page\` DROP COLUMN \`list_texts_production_lines_style\`;`)
  await db.run(sql`ALTER TABLE \`products_page\` DROP COLUMN \`list_texts_standalone_machines\`;`)
  await db.run(sql`ALTER TABLE \`products_page\` DROP COLUMN \`list_texts_standalone_machines_style\`;`)
  await db.run(sql`ALTER TABLE \`products_page\` DROP COLUMN \`list_texts_inquiry\`;`)
  await db.run(sql`ALTER TABLE \`products_page\` DROP COLUMN \`list_texts_inquiry_style\`;`)
  await db.run(sql`ALTER TABLE \`products_page\` DROP COLUMN \`list_texts_whatsapp\`;`)
  await db.run(sql`ALTER TABLE \`products_page\` DROP COLUMN \`list_texts_whatsapp_style\`;`)
  await db.run(sql`ALTER TABLE \`products_page\` DROP COLUMN \`list_texts_view_details\`;`)
  await db.run(sql`ALTER TABLE \`products_page\` DROP COLUMN \`list_texts_view_details_hidden\`;`)
  await db.run(sql`ALTER TABLE \`products_page\` DROP COLUMN \`list_texts_view_details_style\`;`)
  await db.run(sql`ALTER TABLE \`products_page\` DROP COLUMN \`list_texts_empty_text\`;`)
  await db.run(sql`ALTER TABLE \`products_page\` DROP COLUMN \`list_texts_empty_text_style\`;`)
  await db.run(sql`ALTER TABLE \`products_page\` DROP COLUMN \`list_texts_empty_button\`;`)
  await db.run(sql`ALTER TABLE \`products_page\` DROP COLUMN \`list_texts_empty_button_style\`;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` DROP COLUMN \`version_list_texts_production_lines\`;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` DROP COLUMN \`version_list_texts_production_lines_style\`;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` DROP COLUMN \`version_list_texts_standalone_machines\`;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` DROP COLUMN \`version_list_texts_standalone_machines_style\`;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` DROP COLUMN \`version_list_texts_inquiry\`;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` DROP COLUMN \`version_list_texts_inquiry_style\`;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` DROP COLUMN \`version_list_texts_whatsapp\`;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` DROP COLUMN \`version_list_texts_whatsapp_style\`;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` DROP COLUMN \`version_list_texts_view_details\`;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` DROP COLUMN \`version_list_texts_view_details_hidden\`;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` DROP COLUMN \`version_list_texts_view_details_style\`;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` DROP COLUMN \`version_list_texts_empty_text\`;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` DROP COLUMN \`version_list_texts_empty_text_style\`;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` DROP COLUMN \`version_list_texts_empty_button\`;`)
  await db.run(sql`ALTER TABLE \`_products_page_v\` DROP COLUMN \`version_list_texts_empty_button_style\`;`)
}
