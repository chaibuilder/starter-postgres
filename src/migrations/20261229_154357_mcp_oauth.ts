import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "mcp_oauth_clients" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"app" uuid NOT NULL,
  	"client_id" text NOT NULL,
  	"client_secret_hash" text,
  	"client_name" text NOT NULL,
  	"client_uri" text,
  	"logo_uri" text,
  	"redirect_uris" jsonb NOT NULL,
  	"grant_types" jsonb NOT NULL,
  	"response_types" jsonb NOT NULL,
  	"token_endpoint_auth_method" text DEFAULT 'none' NOT NULL,
  	"scope" text,
  	"revoked_at" timestamp with time zone,
  	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
  	CONSTRAINT "mcp_oauth_clients_client_id_unique" UNIQUE("client_id")
  );
  
  CREATE TABLE "mcp_oauth_codes" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"code_hash" text NOT NULL,
  	"app" uuid NOT NULL,
  	"client_id" text NOT NULL,
  	"user_id" uuid NOT NULL,
  	"redirect_uri" text NOT NULL,
  	"code_challenge" text NOT NULL,
  	"code_challenge_method" text DEFAULT 'S256' NOT NULL,
  	"scope" text NOT NULL,
  	"resource" text,
  	"expires_at" timestamp with time zone NOT NULL,
  	"consumed_at" timestamp with time zone,
  	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
  	CONSTRAINT "mcp_oauth_codes_code_hash_unique" UNIQUE("code_hash")
  );
  
  CREATE TABLE "mcp_oauth_tokens" (
  	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  	"family_id" uuid NOT NULL,
  	"source_code_hash" text,
  	"app" uuid NOT NULL,
  	"client_id" text NOT NULL,
  	"user_id" uuid NOT NULL,
  	"access_token_hash" text NOT NULL,
  	"refresh_token_hash" text,
  	"scope" text NOT NULL,
  	"resource" text,
  	"access_expires_at" timestamp with time zone NOT NULL,
  	"refresh_expires_at" timestamp with time zone,
  	"rotated_at" timestamp with time zone,
  	"revoked_at" timestamp with time zone,
  	"last_used_at" timestamp with time zone,
  	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
  	CONSTRAINT "mcp_oauth_tokens_access_token_hash_unique" UNIQUE("access_token_hash"),
  	CONSTRAINT "mcp_oauth_tokens_refresh_token_hash_unique" UNIQUE("refresh_token_hash")
  );
  
  CREATE INDEX "mcp_oauth_clients_app_idx" ON "mcp_oauth_clients" USING btree ("app");
  CREATE INDEX "mcp_oauth_codes_app_client_idx" ON "mcp_oauth_codes" USING btree ("app","client_id");
  CREATE INDEX "mcp_oauth_codes_expires_idx" ON "mcp_oauth_codes" USING btree ("expires_at");
  CREATE INDEX "mcp_oauth_tokens_app_user_idx" ON "mcp_oauth_tokens" USING btree ("app","user_id");
  CREATE INDEX "mcp_oauth_tokens_family_idx" ON "mcp_oauth_tokens" USING btree ("family_id");
  CREATE INDEX "mcp_oauth_tokens_source_code_idx" ON "mcp_oauth_tokens" USING btree ("source_code_hash");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "mcp_oauth_clients" CASCADE;
  DROP TABLE "mcp_oauth_codes" CASCADE;
  DROP TABLE "mcp_oauth_tokens" CASCADE;`)
}
