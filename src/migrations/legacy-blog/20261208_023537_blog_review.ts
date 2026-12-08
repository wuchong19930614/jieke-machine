import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`users_blog_permissions\` (
    \`order\` integer NOT NULL,
    \`parent_id\` integer NOT NULL,
    \`value\` text,
    \`id\` integer PRIMARY KEY NOT NULL,
    FOREIGN KEY (\`parent_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`users_blog_permissions_order_idx\` ON \`users_blog_permissions\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`users_blog_permissions_parent_idx\` ON \`users_blog_permissions\` (\`parent_id\`);`)
  await db.run(sql`CREATE TABLE \`blog_slug_claims\` (
    \`id\` integer PRIMARY KEY NOT NULL,
    \`slug\` text NOT NULL,
    \`article_id\` text NOT NULL,
    \`status\` text NOT NULL,
    \`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
    \`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
  );
  `)
  await db.run(sql`CREATE UNIQUE INDEX \`blog_slug_claims_slug_idx\` ON \`blog_slug_claims\` (\`slug\`);`)
  await db.run(sql`CREATE INDEX \`blog_slug_claims_article_id_idx\` ON \`blog_slug_claims\` (\`article_id\`);`)
  await db.run(sql`CREATE INDEX \`blog_slug_claims_updated_at_idx\` ON \`blog_slug_claims\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`blog_slug_claims_created_at_idx\` ON \`blog_slug_claims\` (\`created_at\`);`)
  await db.run(sql`CREATE TABLE \`blog_version_events\` (
    \`id\` integer PRIMARY KEY NOT NULL,
    \`article_id\` integer NOT NULL,
    \`article_code\` text NOT NULL,
    \`version_id\` numeric NOT NULL,
    \`review_status\` text NOT NULL,
    \`actor_id\` integer NOT NULL,
    \`content_hash\` text NOT NULL,
    \`snapshot\` text NOT NULL,
    \`comments\` text,
    \`topic_confirmed\` integer,
    \`public_url\` text,
    \`published_version_id\` numeric,
    \`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
    \`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
    FOREIGN KEY (\`article_id\`) REFERENCES \`blog_posts\`(\`id\`) ON UPDATE no action ON DELETE set null,
    FOREIGN KEY (\`actor_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE INDEX \`blog_version_events_article_code_idx\` ON \`blog_version_events\` (\`article_code\`);`)
  await db.run(sql`CREATE INDEX \`blog_version_events_article_idx\` ON \`blog_version_events\` (\`article_id\`);`)
  await db.run(sql`CREATE INDEX \`blog_version_events_version_id_idx\` ON \`blog_version_events\` (\`version_id\`);`)
  await db.run(sql`CREATE INDEX \`blog_version_events_actor_idx\` ON \`blog_version_events\` (\`actor_id\`);`)
  await db.run(sql`CREATE INDEX \`blog_version_events_updated_at_idx\` ON \`blog_version_events\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`blog_version_events_created_at_idx\` ON \`blog_version_events\` (\`created_at\`);`)
  await db.run(sql`CREATE TABLE \`product_page_cms_mapping\` (
    \`id\` integer PRIMARY KEY NOT NULL,
    \`product_id\` integer,
    \`planning_product\` text NOT NULL,
    \`page_id\` text NOT NULL,
    \`product_name\` text NOT NULL,
    \`current_slug\` text,
    \`public_url\` text,
    \`status\` text DEFAULT 'pending' NOT NULL,
    \`verified_at\` text,
    \`verified_by_id\` integer,
    \`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
    \`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
    FOREIGN KEY (\`product_id\`) REFERENCES \`products\`(\`id\`) ON UPDATE no action ON DELETE set null,
    FOREIGN KEY (\`verified_by_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE UNIQUE INDEX \`product_page_cms_mapping_planning_product_idx\` ON \`product_page_cms_mapping\` (\`planning_product\`);`)
  await db.run(sql`CREATE UNIQUE INDEX \`product_page_cms_mapping_page_id_idx\` ON \`product_page_cms_mapping\` (\`page_id\`);`)
  await db.run(sql`CREATE UNIQUE INDEX \`product_page_cms_mapping_product_idx\` ON \`product_page_cms_mapping\` (\`product_id\`);`)
  await db.run(sql`CREATE INDEX \`product_page_cms_mapping_verified_by_idx\` ON \`product_page_cms_mapping\` (\`verified_by_id\`);`)
  await db.run(sql`CREATE INDEX \`product_page_cms_mapping_updated_at_idx\` ON \`product_page_cms_mapping\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`product_page_cms_mapping_created_at_idx\` ON \`product_page_cms_mapping\` (\`created_at\`);`)
  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`blog_slug_claims_id\` integer REFERENCES blog_slug_claims(id);`)
  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`blog_version_events_id\` integer REFERENCES blog_version_events(id);`)
  await db.run(sql`ALTER TABLE \`payload_locked_documents_rels\` ADD \`product_page_cms_mapping_id\` integer REFERENCES product_page_cms_mapping(id);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_blog_slug_claims_id_idx\` ON \`payload_locked_documents_rels\` (\`blog_slug_claims_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_blog_version_events_id_idx\` ON \`payload_locked_documents_rels\` (\`blog_version_events_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_product_page_cms_mapping_i_idx\` ON \`payload_locked_documents_rels\` (\`product_page_cms_mapping_id\`);`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE \`users_blog_permissions\`;`)
  await db.run(sql`DROP TABLE \`blog_slug_claims\`;`)
  await db.run(sql`DROP TABLE \`blog_version_events\`;`)
  await db.run(sql`DROP TABLE \`product_page_cms_mapping\`;`)
  await db.run(sql`PRAGMA foreign_keys=OFF;`)
  await db.run(sql`CREATE TABLE \`__new_payload_locked_documents_rels\` (
    \`id\` integer PRIMARY KEY NOT NULL,
    \`order\` integer,
    \`parent_id\` integer NOT NULL,
    \`path\` text NOT NULL,
    \`pages_id\` integer,
    \`products_id\` integer,
    \`cases_id\` integer,
    \`media_id\` integer,
    \`inquiries_id\` integer,
    \`users_id\` integer,
    \`backups_id\` integer,
    \`blog_categories_id\` integer,
    \`blog_posts_id\` integer,
    \`redirects_id\` integer,
    FOREIGN KEY (\`parent_id\`) REFERENCES \`payload_locked_documents\`(\`id\`) ON UPDATE no action ON DELETE cascade,
    FOREIGN KEY (\`pages_id\`) REFERENCES \`pages\`(\`id\`) ON UPDATE no action ON DELETE cascade,
    FOREIGN KEY (\`products_id\`) REFERENCES \`products\`(\`id\`) ON UPDATE no action ON DELETE cascade,
    FOREIGN KEY (\`cases_id\`) REFERENCES \`cases\`(\`id\`) ON UPDATE no action ON DELETE cascade,
    FOREIGN KEY (\`media_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE cascade,
    FOREIGN KEY (\`inquiries_id\`) REFERENCES \`inquiries\`(\`id\`) ON UPDATE no action ON DELETE cascade,
    FOREIGN KEY (\`users_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade,
    FOREIGN KEY (\`backups_id\`) REFERENCES \`backups\`(\`id\`) ON UPDATE no action ON DELETE cascade,
    FOREIGN KEY (\`blog_categories_id\`) REFERENCES \`blog_categories\`(\`id\`) ON UPDATE no action ON DELETE cascade,
    FOREIGN KEY (\`blog_posts_id\`) REFERENCES \`blog_posts\`(\`id\`) ON UPDATE no action ON DELETE cascade,
    FOREIGN KEY (\`redirects_id\`) REFERENCES \`redirects\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`INSERT INTO \`__new_payload_locked_documents_rels\`("id", "order", "parent_id", "path", "pages_id", "products_id", "cases_id", "media_id", "inquiries_id", "users_id", "backups_id", "blog_categories_id", "blog_posts_id", "redirects_id") SELECT "id", "order", "parent_id", "path", "pages_id", "products_id", "cases_id", "media_id", "inquiries_id", "users_id", "backups_id", "blog_categories_id", "blog_posts_id", "redirects_id" FROM \`payload_locked_documents_rels\`;`)
  await db.run(sql`DROP TABLE \`payload_locked_documents_rels\`;`)
  await db.run(sql`ALTER TABLE \`__new_payload_locked_documents_rels\` RENAME TO \`payload_locked_documents_rels\`;`)
  await db.run(sql`PRAGMA foreign_keys=ON;`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_order_idx\` ON \`payload_locked_documents_rels\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_parent_idx\` ON \`payload_locked_documents_rels\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_path_idx\` ON \`payload_locked_documents_rels\` (\`path\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_pages_id_idx\` ON \`payload_locked_documents_rels\` (\`pages_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_products_id_idx\` ON \`payload_locked_documents_rels\` (\`products_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_cases_id_idx\` ON \`payload_locked_documents_rels\` (\`cases_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_media_id_idx\` ON \`payload_locked_documents_rels\` (\`media_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_inquiries_id_idx\` ON \`payload_locked_documents_rels\` (\`inquiries_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_users_id_idx\` ON \`payload_locked_documents_rels\` (\`users_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_backups_id_idx\` ON \`payload_locked_documents_rels\` (\`backups_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_blog_categories_id_idx\` ON \`payload_locked_documents_rels\` (\`blog_categories_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_blog_posts_id_idx\` ON \`payload_locked_documents_rels\` (\`blog_posts_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_redirects_id_idx\` ON \`payload_locked_documents_rels\` (\`redirects_id\`);`)
}
