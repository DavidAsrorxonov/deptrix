import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema.js";

export const snippetLanguage = pgEnum("snippet_language", [
  "TYPESCRIPT",
  "JAVASCRIPT",
  "PYTHON",
  "SQL",
  "RUST",
  "GO",
  "BASH",
  "JAVA",
  "C",
  "CPP",
  "CSHARP",
  "SWIFT",
  "HTML",
  "CSS",
  "JSON",
  "YAML",
  "MARKDOWN",
  "PLAINTEXT",
]);

export const snipperVisibility = pgEnum("snippet_visibility", [
  "PRIVATE",
  "PUBLIC",
]);

const instant = (name: string) =>
  timestamp(name, { withTimezone: true, precision: 3 });

export const snippets = pgTable(
  "snippets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 120 }).notNull(),
    description: text("description"),
    filename: varchar("filename", { length: 255 }),
    language: snippetLanguage("language").notNull(),
    code: text("code").notNull(),
    visibility: snipperVisibility("visibility").default("PRIVATE").notNull(),
    shareId: uuid("share_id").unique(),
    publishedAt: instant("published_at"),
    createdAt: instant("created_at").defaultNow().notNull(),
    updatedAt: instant("updated_at").defaultNow().notNull(),
  },
  (t) => [
    unique("snippets_owner_id_id_key").on(t.ownerId, t.id),
    check(
      "snippets_title_valid",
      sql`${t.title} ~ '[^[:space:]]' AND ${t.title} !~ '^[[:space:]]|[[:space:]]$'`,
    ),
    check(
      "snippets_description_length",
      sql`char_length(${t.description}) <= 2000`,
    ),
    check(
      "snippets_filename_valid",
      sql`
    ${t.filename} ~ '[^[:space:]]' AND ${t.filename} NOT IN ('.', '..')
    AND strpos(${t.filename}, '/') = 0 AND strpos(${t.filename}, chr(92)) = 0
  `,
    ),
    check(
      "snippets_code_valid",
      sql`octet_length(${t.code}) <= 65536 AND ${t.code} ~ '[^[:space:]]'`,
    ),
    check(
      "snippets_publication_valid",
      sql`
    (${t.visibility} = 'PRIVATE' AND ${t.shareId} IS NULL AND ${t.publishedAt} IS NULL)
    OR (${t.visibility} = 'PUBLIC' AND ${t.shareId} IS NOT NULL AND ${t.publishedAt} IS NOT NULL)
  `,
    ),
    index("snippets_owner_created_idx").on(t.ownerId, t.createdAt, t.id),
    index("snippets_owner_updated_idx").on(t.ownerId, t.updatedAt, t.id),
    index("snippets_owner_title_idx").on(
      t.ownerId,
      sql`(lower(${t.title}) COLLATE "C")`,
      t.id,
    ),
    index("snippets_owner_language_idx").on(t.ownerId, t.language),
    index("snippets_owner_visibility_idx").on(t.ownerId, t.visibility),
  ],
);

export const tags = pgTable(
  "tags",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 40 }).notNull(),
    createdAt: instant("created_at").defaultNow().notNull(),
    updated_at: instant("updated_at").defaultNow().notNull(),
  },
  (t) => [
    unique("tags_owner_id_id_key").on(t.ownerId, t.id),
    unique("tags_owner_name_key").on(t.ownerId, t.name),
    check(
      "tags_name_valid",
      sql`${t.name} <> '' AND ${t.name} !~ '^[[:space:]]|[[:space:]]$'`,
    ),
  ],
);

export const snippetTags = pgTable(
  "snippet_tags",
  {
    ownerId: text("owner_id").notNull(),
    snippetId: uuid("snippet_id").notNull(),
    tagId: uuid("tag_id").notNull(),
    createdAt: instant("created_at").defaultNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.snippetId, t.tagId] }),
    foreignKey({
      name: "snippet_tags_owner_snippet_fk",
      columns: [t.ownerId, t.snippetId],
      foreignColumns: [snippets.ownerId, snippets.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "snippet_tags_owner_tag_fk",
      columns: [t.ownerId, t.tagId],
      foreignColumns: [tags.ownerId, tags.id],
    }).onDelete("cascade"),
    index("snippet_tags_owner_tag_idx").on(t.ownerId, t.tagId, t.snippetId),
  ],
);

export const snippetDependencies = pgTable(
  "snippet_dependencies",
  {
    ownerId: text("owner_id").notNull(),
    snippetId: uuid("snippet_id").notNull(),
    dependsOnId: uuid("depends_on_id").notNull(),
    createdAt: instant("created_at").defaultNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.snippetId, t.dependsOnId] }),
    check(
      "snippet_dependencies_no_self",
      sql`${t.snippetId} <> ${t.dependsOnId}`,
    ),
    foreignKey({
      name: "snippet_dependencies_source_fk",
      columns: [t.ownerId, t.snippetId],
      foreignColumns: [snippets.ownerId, snippets.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "snippet_dependencies_target_fk",
      columns: [t.ownerId, t.dependsOnId],
      foreignColumns: [snippets.ownerId, snippets.id],
    }).onDelete("cascade"),
    index("snippet_dependencies_outgoing_idx").on(
      t.ownerId,
      t.snippetId,
      t.dependsOnId,
    ),
    index("snippet_dependencies_incoming_idx").on(
      t.ownerId,
      t.dependsOnId,
      t.snippetId,
    ),
  ],
);
