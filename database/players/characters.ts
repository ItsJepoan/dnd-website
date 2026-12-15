import { sql } from "drizzle-orm";
import {
  check, foreignKey, index, integer, primaryKey, sqliteTable, text, uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { user } from "./schema.js";

// Content IDs refer to the separate dnd_content binding. Validate those in the Worker.
const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;
const abilities = ["str", "dex", "con", "int", "wis", "cha"] as const;
const ranks = ["none", "half", "proficient", "expertise"] as const;
const methods = ["standard_array", "point_buy", "4d6_drop_lowest", "1d20", "manual"] as const;
const id = () => text("id").primaryKey();
const flag = (name: string) => integer(name, { mode: "boolean" }).notNull().default(false);
const count = (name: string) => integer(name).notNull().default(0);

export const character = sqliteTable("character", {
  id: id(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  name: text("name").notNull().default(""),
  creationStatus: text("creation_status", { enum: ["draft", "completed"] }).notNull().default("draft"),
  speciesId: text("species_id"),
  lineageId: text("lineage_id"),
  backgroundId: text("background_id"),
  classId: text("class_id"),
  subclassId: text("subclass_id"),
  level: integer("level").notNull().default(1),
  xp: count("xp"),
  scoreMethod: text("score_method", { enum: methods }),
  selectedAcRuleId: text("selected_ac_rule_id"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(now)
    .$onUpdate(() => new Date()),
}, t => [
  index("character_owner").on(t.userId, t.updatedAt),
  check("valid_progress", sql`${t.level} >= 1 AND ${t.xp} >= 0`),
  check("valid_origin", sql`(${t.subclassId} IS NULL OR ${t.classId} IS NOT NULL)
    AND (${t.lineageId} IS NULL OR ${t.speciesId} IS NOT NULL)`),
  check("valid_creation", sql`${t.creationStatus} = 'draft' OR
    (${t.creationStatus} = 'completed' AND length(trim(${t.name})) > 0
    AND ${t.speciesId} IS NOT NULL AND ${t.backgroundId} IS NOT NULL
    AND ${t.classId} IS NOT NULL AND ${t.scoreMethod} IS NOT NULL)`),
  check("valid_method", sql`${t.scoreMethod} IN ('standard_array','point_buy','4d6_drop_lowest','1d20','manual')`),
]);

const owner = () => text("character_id").notNull().references(() => character.id, { onDelete: "cascade" });
const ability = () => text("ability", { enum: abilities }).notNull();
const rank = () => text("proficiency_rank", { enum: ranks }).notNull().default("none");

export const profile = sqliteTable("character_profile", {
  characterId: owner().primaryKey(),
  alignment: text("alignment"), age: text("age"), gender: text("gender"),
  height: text("height"), weight: text("weight"), eyes: text("eyes"),
  hair: text("hair"), skin: text("skin"), distinguishingMarks: text("distinguishing_marks"),
  appearance: text("appearance"), traits: text("traits"), ideals: text("ideals"),
  bonds: text("bonds"), flaws: text("flaws"), backstory: text("backstory"),
  goals: text("goals"), fears: text("fears"), secrets: text("secrets"),
});

export const image = sqliteTable("character_image", {
  id: id(), characterId: owner(), storageKey: text("storage_key").notNull().unique(),
  fileType: text("file_type").notNull(), width: integer("width"), height: integer("height"),
  caption: text("caption"), isPortrait: flag("is_portrait"),
  uploadedAt: integer("uploaded_at", { mode: "timestamp_ms" }).notNull().default(now),
}, t => [
  index("images_by_character").on(t.characterId),
  uniqueIndex("one_portrait").on(t.characterId).where(sql`${t.isPortrait} = 1`),
  check("portrait_flag", sql`${t.isPortrait} IN (0,1)`),
]);

export const originChoice = sqliteTable("character_origin_choice", {
  characterId: owner(), sourceId: text("source_id").notNull(),
  groupId: text("group_id").notNull(), optionId: text("option_id").notNull(),
}, t => [primaryKey({ columns: [t.characterId, t.sourceId, t.groupId, t.optionId] })]);

// Base scores are creation inputs. Current scores and modifiers are derived.
export const abilityScore = sqliteTable("character_ability", {
  characterId: owner(), ability: ability(), baseScore: integer("base_score").notNull(),
  maximum: integer("maximum"),
}, t => [
  primaryKey({ columns: [t.characterId, t.ability] }),
  check("valid_ability", sql`${t.ability} IN ('str','dex','con','int','wis','cha')`),
  check("valid_score", sql`${t.baseScore} >= 1 AND (${t.maximum} IS NULL OR ${t.maximum} >= ${t.baseScore})`),
]);

export const skill = sqliteTable("character_skill", {
  id: id(), characterId: owner(), skillId: text("skill_id").notNull(),
  ability: ability(), proficiencyRank: rank(),
}, t => [
  uniqueIndex("one_skill").on(t.characterId, t.skillId),
  check("skill_ability", sql`${t.ability} IN ('str','dex','con','int','wis','cha')`),
  check("skill_rank", sql`${t.proficiencyRank} IN ('none','half','proficient','expertise')`),
]);

export const savingThrow = sqliteTable("character_save", {
  id: id(), characterId: owner(), ability: ability(), proficiencyRank: rank(),
}, t => [
  uniqueIndex("one_save").on(t.characterId, t.ability),
  check("save_ability", sql`${t.ability} IN ('str','dex','con','int','wis','cha')`),
  check("save_rank", sql`${t.proficiencyRank} IN ('none','half','proficient','expertise')`),
]);

export const health = sqliteTable("character_health", {
  characterId: owner().primaryKey(), currentHp: count("current_hp"),
  maximumHp: count("maximum_hp"), temporaryHp: count("temporary_hp"),
  deathSuccesses: count("death_successes"), deathFailures: count("death_failures"),
  inspiration: count("inspiration"),
}, t => [
  check("hp_range", sql`${t.currentHp} BETWEEN 0 AND ${t.maximumHp} AND ${t.temporaryHp} >= 0`),
  check("death_marks", sql`${t.deathSuccesses} BETWEEN 0 AND 3 AND ${t.deathFailures} BETWEEN 0 AND 3`),
  check("inspiration_count", sql`${t.inspiration} >= 0`),
]);

export const hitDice = sqliteTable("character_hit_dice", {
  characterId: owner(), dieType: text("die_type").notNull(),
  total: count("total"), remaining: count("remaining"),
}, t => [
  primaryKey({ columns: [t.characterId, t.dieType] }),
  check("remaining_dice", sql`${t.remaining} BETWEEN 0 AND ${t.total}`),
]);

export const feature = sqliteTable("character_feature", {
  id: id(), characterId: owner(), featureId: text("feature_id").notNull(),
  sourceEntryId: text("source_entry_id"), choiceId: text("choice_id"), optionId: text("option_id"),
}, t => [index("features_by_character").on(t.characterId)]);

export const training = sqliteTable("character_training", {
  characterId: owner(), proficiencyId: text("proficiency_id").notNull(),
  proficiencyRank: rank(), sourceEntryId: text("source_entry_id"),
}, t => [
  primaryKey({ columns: [t.characterId, t.proficiencyId] }),
  check("training_rank", sql`${t.proficiencyRank} IN ('none','half','proficient','expertise')`),
]);

export const language = sqliteTable("character_language", {
  characterId: owner(), languageId: text("language_id").notNull(),
  sourceEntryId: text("source_entry_id"), spoken: flag("spoken"), written: flag("written"),
}, t => [primaryKey({ columns: [t.characterId, t.languageId] })]);

export const inventory = sqliteTable("character_inventory", {
  id: id(), characterId: owner(), itemId: text("item_id").notNull(),
  quantity: integer("quantity").notNull().default(1), equippedSlot: text("equipped_slot"),
  attuned: flag("attuned"), chargesRemaining: integer("charges_remaining"),
}, t => [
  index("inventory_by_character").on(t.characterId),
  check("inventory_quantity", sql`${t.quantity} > 0 AND (${t.chargesRemaining} IS NULL OR ${t.chargesRemaining} >= 0)`),
]);

export const wallet = sqliteTable("character_wallet", {
  characterId: owner(), currencyId: text("currency_id").notNull(), amount: count("amount"),
}, t => [
  primaryKey({ columns: [t.characterId, t.currencyId] }),
  check("nonnegative_balance", sql`${t.amount} >= 0`),
]);

export const castingSource = sqliteTable("character_casting_source", {
  id: id(), characterId: owner(), sourceEntryId: text("source_entry_id").notNull(),
  ability: ability(), castingMode: text("casting_mode").notNull(),
}, t => [
  uniqueIndex("casting_by_character").on(t.characterId, t.id),
  check("casting_ability", sql`${t.ability} IN ('str','dex','con','int','wis','cha')`),
]);

export const spell = sqliteTable("character_spell", {
  castingSourceId: text("casting_source_id").notNull().references(() => castingSource.id, { onDelete: "cascade" }),
  spellId: text("spell_id").notNull(), known: flag("known"), prepared: flag("prepared"),
  alwaysPrepared: flag("always_prepared"), inSpellbook: flag("in_spellbook"),
  freeUsesSpent: count("free_uses_spent"),
}, t => [
  primaryKey({ columns: [t.castingSourceId, t.spellId] }),
  check("nonnegative_uses", sql`${t.freeUsesSpent} >= 0`),
]);

export const spellPool = sqliteTable("character_spell_pool", {
  characterId: owner(), poolType: text("pool_type").notNull(),
  spellLevel: integer("spell_level").notNull(), slotsUsed: count("slots_used"),
}, t => [
  primaryKey({ columns: [t.characterId, t.poolType, t.spellLevel] }),
  check("valid_pool", sql`${t.slotsUsed} >= 0 AND ${t.spellLevel} > 0`),
]);

export const concentration = sqliteTable("character_concentration", {
  characterId: owner().primaryKey(), castingSourceId: text("casting_source_id").notNull(),
  spellId: text("spell_id").notNull(), castAtLevel: count("cast_at_level"),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull().default(now),
}, t => [
  foreignKey({ columns: [t.characterId, t.castingSourceId],
    foreignColumns: [castingSource.characterId, castingSource.id] }).onDelete("cascade"),
  foreignKey({ columns: [t.castingSourceId, t.spellId],
    foreignColumns: [spell.castingSourceId, spell.spellId] }).onDelete("cascade"),
  check("valid_cast_level", sql`${t.castAtLevel} >= 0`),
]);
