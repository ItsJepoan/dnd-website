import { sql } from "drizzle-orm";
import { check, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Reference pages are independent of the smaller set of executable character rules.
export const referenceSource = sqliteTable("reference_source", {
  code: text("code").primaryKey(),
  title: text("title").notNull(),
  url: text("url").notNull(),
});

export const article = sqliteTable("article", {
  id: text("id").primaryKey(),
  edition: integer("edition").notNull(),
  section: text("section").notNull(),
  name: text("name").notNull(),
  source: text("source").notNull().references(() => referenceSource.code),
  page: integer("page"),
  topic: text("topic").notNull(),
  summary: text("summary").notNull(),
  detail: text("detail", {mode:"json"}).notNull(),
}, t => [
  index("article_directory").on(t.edition,t.section,t.name),
  check("article_edition",sql`${t.edition} IN (2014,2024)`),
  check("article_detail",sql`json_valid(${t.detail})`),
]);
// Edition-qualified IDs are stable across the two D1 bindings.
export const entry = sqliteTable(
  "entry",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(),
    name: text("name").notNull(),
    summary: text("summary").notNull(),
    data: text("data", { mode: "json" }).notNull().default({}),
  },
  (t) => [check("valid_data", sql`json_valid(${t.data})`)],
);

const ref = (key: string) =>
  text(key)
    .notNull()
    .references(() => entry.id);
export const grant = sqliteTable(
  "entry_grant",
  {
    source: ref("source"),
    target: ref("target"),
    level: integer("level").notNull().default(1),
  },
  (t) => [
    primaryKey({ columns: [t.source, t.target, t.level] }),
    check(
      "valid_grant",
      sql`${t.source} != ${t.target} AND ${t.level} BETWEEN 1 AND 20`,
    ),
  ],
);

export const choice = sqliteTable(
  "choice_option",
  {
    source: ref("source"),
    slot: text("slot").notNull(),
    target: ref("target"),
    level: integer("level").notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.source, t.slot, t.target] })],
);

export const progression = sqliteTable(
  "class_level",
  {
    classId: ref("class_id"),
    level: integer("level").notNull(),
    xp: integer("xp").notNull(),
    proficiency: integer("proficiency").notNull(),
    data: text("data", { mode: "json" }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.classId, t.level] }),
    check(
      "level_range",
      sql`${t.level} BETWEEN 1 AND 20 AND json_valid(${t.data})`,
    ),
  ],
);

export const kit = sqliteTable(
  "kit_item",
  {
    kitId: ref("kit_id"),
    itemId: ref("item_id"),
    quantity: integer("quantity").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.kitId, t.itemId] }),
    check("positive_quantity", sql`${t.quantity}>0`),
  ],
);
