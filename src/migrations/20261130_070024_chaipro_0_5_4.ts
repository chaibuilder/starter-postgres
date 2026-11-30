import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "ai_page_edits" (
  	"pageId" uuid PRIMARY KEY NOT NULL,
  	"app" uuid NOT NULL,
  	"userId" text NOT NULL,
  	"tokenId" uuid,
  	"tokenLabel" text DEFAULT '' NOT NULL,
  	"lastTool" text DEFAULT '' NOT NULL,
  	"startedAt" timestamp with time zone DEFAULT now() NOT NULL,
  	"lastActivityAt" timestamp with time zone DEFAULT now() NOT NULL,
  	"expiresAt" timestamp with time zone NOT NULL
  );
  
  CREATE TABLE "app_theme_revisions" (
  	"uid" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"app" uuid NOT NULL,
  	"theme" jsonb,
  	"designTokens" jsonb,
  	"type" text,
  	"currentEditor" text,
  	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "ai_logs" DROP CONSTRAINT "ai_logs_app_fkey";
  
  ALTER TABLE "ai_logs" DROP CONSTRAINT "ai_logs_client_fkey";
  
  ALTER TABLE "app_pages" ADD COLUMN "upstream" uuid;
  ALTER TABLE "app_pages" ADD COLUMN "useUpstream" boolean DEFAULT false NOT NULL;
  ALTER TABLE "app_pages_online" ADD COLUMN "source" text;
  ALTER TABLE "app_pages_online" ADD COLUMN "upstream" uuid;
  ALTER TABLE "app_pages_online" ADD COLUMN "useUpstream" boolean DEFAULT false NOT NULL;
  ALTER TABLE "app_pages_revisions" ADD COLUMN "source" text;
  ALTER TABLE "users" ADD COLUMN "enable_a_p_i_key" boolean;
  ALTER TABLE "users" ADD COLUMN "api_key" varchar;
  ALTER TABLE "users" ADD COLUMN "api_key_index" varchar;
  ALTER TABLE "ai_page_edits" ADD CONSTRAINT "ai_page_edits_page_fkey" FOREIGN KEY ("pageId") REFERENCES "public"."app_pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "ai_page_edits" ADD CONSTRAINT "ai_page_edits_app_fkey" FOREIGN KEY ("app") REFERENCES "public"."apps"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "app_theme_revisions" ADD CONSTRAINT "app_theme_revisions_app_fkey" FOREIGN KEY ("app") REFERENCES "public"."apps"("id") ON DELETE no action ON UPDATE no action;
  CREATE INDEX "ai_page_edits_app_idx" ON "ai_page_edits" USING btree ("app" uuid_ops);
  CREATE INDEX "idx_app_pages_upstream" ON "app_pages" USING btree ("upstream") WHERE "app_pages"."upstream" is not null;
  CREATE INDEX "idx_app_pages_online_upstream" ON "app_pages_online" USING btree ("upstream") WHERE "app_pages_online"."upstream" is not null;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "ai_page_edits" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "app_theme_revisions" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "ai_page_edits" CASCADE;
  DROP TABLE "app_theme_revisions" CASCADE;
  DROP INDEX "idx_app_pages_upstream";
  DROP INDEX "idx_app_pages_online_upstream";
  ALTER TABLE "ai_logs" ADD CONSTRAINT "ai_logs_app_fkey" FOREIGN KEY ("app") REFERENCES "public"."apps"("id") ON DELETE no action ON UPDATE no action;
  ALTER TABLE "ai_logs" ADD CONSTRAINT "ai_logs_client_fkey" FOREIGN KEY ("client") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;
  ALTER TABLE "app_pages" DROP COLUMN "upstream";
  ALTER TABLE "app_pages" DROP COLUMN "useUpstream";
  ALTER TABLE "app_pages_online" DROP COLUMN "source";
  ALTER TABLE "app_pages_online" DROP COLUMN "upstream";
  ALTER TABLE "app_pages_online" DROP COLUMN "useUpstream";
  ALTER TABLE "app_pages_revisions" DROP COLUMN "source";
  ALTER TABLE "users" DROP COLUMN "enable_a_p_i_key";
  ALTER TABLE "users" DROP COLUMN "api_key";
  ALTER TABLE "users" DROP COLUMN "api_key_index";`)
}
