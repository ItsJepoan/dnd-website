import { sql } from "drizzle-orm";
import {
  check,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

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
