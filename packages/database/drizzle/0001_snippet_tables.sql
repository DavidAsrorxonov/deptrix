CREATE TYPE "public"."snippet_visibility" AS ENUM('PRIVATE', 'PUBLIC');--> statement-breakpoint
CREATE TYPE "public"."snippet_language" AS ENUM('TYPESCRIPT', 'JAVASCRIPT', 'PYTHON', 'SQL', 'RUST', 'GO', 'BASH', 'JAVA', 'C', 'CPP', 'CSHARP', 'SWIFT', 'HTML', 'CSS', 'JSON', 'YAML', 'MARKDOWN', 'PLAINTEXT');--> statement-breakpoint
CREATE TABLE "snippet_dependencies" (
	"owner_id" text NOT NULL,
	"snippet_id" uuid NOT NULL,
	"depends_on_id" uuid NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "snippet_dependencies_snippet_id_depends_on_id_pk" PRIMARY KEY("snippet_id","depends_on_id"),
	CONSTRAINT "snippet_dependencies_no_self" CHECK ("snippet_dependencies"."snippet_id" <> "snippet_dependencies"."depends_on_id")
);
--> statement-breakpoint
CREATE TABLE "snippet_tags" (
	"owner_id" text NOT NULL,
	"snippet_id" uuid NOT NULL,
	"tag_id" uuid NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "snippet_tags_snippet_id_tag_id_pk" PRIMARY KEY("snippet_id","tag_id")
);
--> statement-breakpoint
CREATE TABLE "snippets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"title" varchar(120) NOT NULL,
	"description" text,
	"filename" varchar(255),
	"language" "snippet_language" NOT NULL,
	"code" text NOT NULL,
	"visibility" "snippet_visibility" DEFAULT 'PRIVATE' NOT NULL,
	"share_id" uuid,
	"published_at" timestamp (3) with time zone,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "snippets_share_id_unique" UNIQUE("share_id"),
	CONSTRAINT "snippets_owner_id_id_key" UNIQUE("owner_id","id"),
	CONSTRAINT "snippets_title_valid" CHECK ("snippets"."title" ~ '[^[:space:]]' AND "snippets"."title" !~ '^[[:space:]]|[[:space:]]$'),
	CONSTRAINT "snippets_description_length" CHECK (char_length("snippets"."description") <= 2000),
	CONSTRAINT "snippets_filename_valid" CHECK (
    "snippets"."filename" ~ '[^[:space:]]' AND "snippets"."filename" NOT IN ('.', '..')
    AND strpos("snippets"."filename", '/') = 0 AND strpos("snippets"."filename", chr(92)) = 0
  ),
	CONSTRAINT "snippets_code_valid" CHECK (octet_length("snippets"."code") <= 65536 AND "snippets"."code" ~ '[^[:space:]]'),
	CONSTRAINT "snippets_publication_valid" CHECK (
    ("snippets"."visibility" = 'PRIVATE' AND "snippets"."share_id" IS NULL AND "snippets"."published_at" IS NULL)
    OR ("snippets"."visibility" = 'PUBLIC' AND "snippets"."share_id" IS NOT NULL AND "snippets"."published_at" IS NOT NULL)
  )
);
--> statement-breakpoint
CREATE TABLE "tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"name" varchar(40) NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tags_owner_id_id_key" UNIQUE("owner_id","id"),
	CONSTRAINT "tags_owner_name_key" UNIQUE("owner_id","name"),
	CONSTRAINT "tags_name_valid" CHECK ("tags"."name" <> '' AND "tags"."name" !~ '^[[:space:]]|[[:space:]]$')
);
--> statement-breakpoint
ALTER TABLE "snippet_dependencies" ADD CONSTRAINT "snippet_dependencies_source_fk" FOREIGN KEY ("owner_id","snippet_id") REFERENCES "public"."snippets"("owner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snippet_dependencies" ADD CONSTRAINT "snippet_dependencies_target_fk" FOREIGN KEY ("owner_id","depends_on_id") REFERENCES "public"."snippets"("owner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snippet_tags" ADD CONSTRAINT "snippet_tags_owner_snippet_fk" FOREIGN KEY ("owner_id","snippet_id") REFERENCES "public"."snippets"("owner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snippet_tags" ADD CONSTRAINT "snippet_tags_owner_tag_fk" FOREIGN KEY ("owner_id","tag_id") REFERENCES "public"."tags"("owner_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snippets" ADD CONSTRAINT "snippets_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tags" ADD CONSTRAINT "tags_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "snippet_dependencies_outgoing_idx" ON "snippet_dependencies" USING btree ("owner_id","snippet_id","depends_on_id");--> statement-breakpoint
CREATE INDEX "snippet_dependencies_incoming_idx" ON "snippet_dependencies" USING btree ("owner_id","depends_on_id","snippet_id");--> statement-breakpoint
CREATE INDEX "snippet_tags_owner_tag_idx" ON "snippet_tags" USING btree ("owner_id","tag_id","snippet_id");--> statement-breakpoint
CREATE INDEX "snippets_owner_created_idx" ON "snippets" USING btree ("owner_id","created_at","id");--> statement-breakpoint
CREATE INDEX "snippets_owner_updated_idx" ON "snippets" USING btree ("owner_id","updated_at","id");--> statement-breakpoint
CREATE INDEX "snippets_owner_title_idx" ON "snippets" USING btree ("owner_id",(lower("title") COLLATE "C"),"id");--> statement-breakpoint
CREATE INDEX "snippets_owner_language_idx" ON "snippets" USING btree ("owner_id","language");--> statement-breakpoint
CREATE INDEX "snippets_owner_visibility_idx" ON "snippets" USING btree ("owner_id","visibility");