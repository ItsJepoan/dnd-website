CREATE TABLE `character_ability` (
	`character_id` text NOT NULL,
	`ability` text NOT NULL,
	`base_score` integer NOT NULL,
	`maximum` integer,
	PRIMARY KEY(`character_id`, `ability`),
	FOREIGN KEY (`character_id`) REFERENCES `character`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "valid_ability" CHECK("character_ability"."ability" IN ('str','dex','con','int','wis','cha')),
	CONSTRAINT "valid_score" CHECK("character_ability"."base_score" >= 1 AND ("character_ability"."maximum" IS NULL OR "character_ability"."maximum" >= "character_ability"."base_score"))
);
--> statement-breakpoint
CREATE TABLE `character_casting_source` (
	`id` text PRIMARY KEY NOT NULL,
	`character_id` text NOT NULL,
	`source_entry_id` text NOT NULL,
	`ability` text NOT NULL,
	`casting_mode` text NOT NULL,
	FOREIGN KEY (`character_id`) REFERENCES `character`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "casting_ability" CHECK("character_casting_source"."ability" IN ('str','dex','con','int','wis','cha'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `casting_by_character` ON `character_casting_source` (`character_id`,`id`);--> statement-breakpoint
CREATE TABLE `character` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`creation_status` text DEFAULT 'draft' NOT NULL,
	`species_id` text,
	`lineage_id` text,
	`background_id` text,
	`class_id` text,
	`subclass_id` text,
	`level` integer DEFAULT 1 NOT NULL,
	`xp` integer DEFAULT 0 NOT NULL,
	`score_method` text,
	`selected_ac_rule_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "valid_progress" CHECK("character"."level" >= 1 AND "character"."xp" >= 0),
	CONSTRAINT "valid_origin" CHECK(("character"."subclass_id" IS NULL OR "character"."class_id" IS NOT NULL)
    AND ("character"."lineage_id" IS NULL OR "character"."species_id" IS NOT NULL)),
	CONSTRAINT "valid_creation" CHECK("character"."creation_status" = 'draft' OR
    ("character"."creation_status" = 'completed' AND length(trim("character"."name")) > 0
    AND "character"."species_id" IS NOT NULL AND "character"."background_id" IS NOT NULL
    AND "character"."class_id" IS NOT NULL AND "character"."score_method" IS NOT NULL)),
	CONSTRAINT "valid_method" CHECK("character"."score_method" IN ('standard_array','point_buy','4d6_drop_lowest','1d20','manual'))
);
--> statement-breakpoint
CREATE INDEX `character_owner` ON `character` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `character_concentration` (
	`character_id` text PRIMARY KEY NOT NULL,
	`casting_source_id` text NOT NULL,
	`spell_id` text NOT NULL,
	`cast_at_level` integer DEFAULT 0 NOT NULL,
	`started_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`character_id`) REFERENCES `character`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`character_id`,`casting_source_id`) REFERENCES `character_casting_source`(`character_id`,`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`casting_source_id`,`spell_id`) REFERENCES `character_spell`(`casting_source_id`,`spell_id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "valid_cast_level" CHECK("character_concentration"."cast_at_level" >= 0)
);
--> statement-breakpoint
CREATE TABLE `character_feature` (
	`id` text PRIMARY KEY NOT NULL,
	`character_id` text NOT NULL,
	`feature_id` text NOT NULL,
	`source_entry_id` text,
	`choice_id` text,
	`option_id` text,
	FOREIGN KEY (`character_id`) REFERENCES `character`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `features_by_character` ON `character_feature` (`character_id`);--> statement-breakpoint
CREATE TABLE `character_health` (
	`character_id` text PRIMARY KEY NOT NULL,
	`current_hp` integer DEFAULT 0 NOT NULL,
	`maximum_hp` integer DEFAULT 0 NOT NULL,
	`temporary_hp` integer DEFAULT 0 NOT NULL,
	`death_successes` integer DEFAULT 0 NOT NULL,
	`death_failures` integer DEFAULT 0 NOT NULL,
	`inspiration` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`character_id`) REFERENCES `character`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "hp_range" CHECK("character_health"."current_hp" BETWEEN 0 AND "character_health"."maximum_hp" AND "character_health"."temporary_hp" >= 0),
	CONSTRAINT "death_marks" CHECK("character_health"."death_successes" BETWEEN 0 AND 3 AND "character_health"."death_failures" BETWEEN 0 AND 3),
	CONSTRAINT "inspiration_count" CHECK("character_health"."inspiration" >= 0)
);
--> statement-breakpoint
CREATE TABLE `character_hit_dice` (
	`character_id` text NOT NULL,
	`die_type` text NOT NULL,
	`total` integer DEFAULT 0 NOT NULL,
	`remaining` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`character_id`, `die_type`),
	FOREIGN KEY (`character_id`) REFERENCES `character`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "remaining_dice" CHECK("character_hit_dice"."remaining" BETWEEN 0 AND "character_hit_dice"."total")
);
--> statement-breakpoint
CREATE TABLE `character_image` (
	`id` text PRIMARY KEY NOT NULL,
	`character_id` text NOT NULL,
	`storage_key` text NOT NULL,
	`file_type` text NOT NULL,
	`width` integer,
	`height` integer,
	`caption` text,
	`is_portrait` integer DEFAULT false NOT NULL,
	`uploaded_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`character_id`) REFERENCES `character`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "portrait_flag" CHECK("character_image"."is_portrait" IN (0,1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `character_image_storage_key_unique` ON `character_image` (`storage_key`);--> statement-breakpoint
CREATE INDEX `images_by_character` ON `character_image` (`character_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `one_portrait` ON `character_image` (`character_id`) WHERE "character_image"."is_portrait" = 1;--> statement-breakpoint
CREATE TABLE `character_inventory` (
	`id` text PRIMARY KEY NOT NULL,
	`character_id` text NOT NULL,
	`item_id` text NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`equipped_slot` text,
	`attuned` integer DEFAULT false NOT NULL,
	`charges_remaining` integer,
	FOREIGN KEY (`character_id`) REFERENCES `character`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "inventory_quantity" CHECK("character_inventory"."quantity" > 0 AND ("character_inventory"."charges_remaining" IS NULL OR "character_inventory"."charges_remaining" >= 0))
);
--> statement-breakpoint
CREATE INDEX `inventory_by_character` ON `character_inventory` (`character_id`);--> statement-breakpoint
CREATE TABLE `character_language` (
	`character_id` text NOT NULL,
	`language_id` text NOT NULL,
	`source_entry_id` text,
	`spoken` integer DEFAULT false NOT NULL,
	`written` integer DEFAULT false NOT NULL,
	PRIMARY KEY(`character_id`, `language_id`),
	FOREIGN KEY (`character_id`) REFERENCES `character`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `character_origin_choice` (
	`character_id` text NOT NULL,
	`source_id` text NOT NULL,
	`group_id` text NOT NULL,
	`option_id` text NOT NULL,
	PRIMARY KEY(`character_id`, `source_id`, `group_id`, `option_id`),
	FOREIGN KEY (`character_id`) REFERENCES `character`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `character_profile` (
	`character_id` text PRIMARY KEY NOT NULL,
	`alignment` text,
	`age` text,
	`gender` text,
	`height` text,
	`weight` text,
	`eyes` text,
	`hair` text,
	`skin` text,
	`distinguishing_marks` text,
	`appearance` text,
	`traits` text,
	`ideals` text,
	`bonds` text,
	`flaws` text,
	`backstory` text,
	`goals` text,
	`fears` text,
	`secrets` text,
	FOREIGN KEY (`character_id`) REFERENCES `character`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `character_save` (
	`id` text PRIMARY KEY NOT NULL,
	`character_id` text NOT NULL,
	`ability` text NOT NULL,
	`proficiency_rank` text DEFAULT 'none' NOT NULL,
	FOREIGN KEY (`character_id`) REFERENCES `character`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "save_ability" CHECK("character_save"."ability" IN ('str','dex','con','int','wis','cha')),
	CONSTRAINT "save_rank" CHECK("character_save"."proficiency_rank" IN ('none','half','proficient','expertise'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_save` ON `character_save` (`character_id`,`ability`);--> statement-breakpoint
CREATE TABLE `character_skill` (
	`id` text PRIMARY KEY NOT NULL,
	`character_id` text NOT NULL,
	`skill_id` text NOT NULL,
	`ability` text NOT NULL,
	`proficiency_rank` text DEFAULT 'none' NOT NULL,
	FOREIGN KEY (`character_id`) REFERENCES `character`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "skill_ability" CHECK("character_skill"."ability" IN ('str','dex','con','int','wis','cha')),
	CONSTRAINT "skill_rank" CHECK("character_skill"."proficiency_rank" IN ('none','half','proficient','expertise'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `one_skill` ON `character_skill` (`character_id`,`skill_id`);--> statement-breakpoint
CREATE TABLE `character_spell` (
	`casting_source_id` text NOT NULL,
	`spell_id` text NOT NULL,
	`known` integer DEFAULT false NOT NULL,
	`prepared` integer DEFAULT false NOT NULL,
	`always_prepared` integer DEFAULT false NOT NULL,
	`in_spellbook` integer DEFAULT false NOT NULL,
	`free_uses_spent` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`casting_source_id`, `spell_id`),
	FOREIGN KEY (`casting_source_id`) REFERENCES `character_casting_source`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "nonnegative_uses" CHECK("character_spell"."free_uses_spent" >= 0)
);
--> statement-breakpoint
CREATE TABLE `character_spell_pool` (
	`character_id` text NOT NULL,
	`pool_type` text NOT NULL,
	`spell_level` integer NOT NULL,
	`slots_used` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`character_id`, `pool_type`, `spell_level`),
	FOREIGN KEY (`character_id`) REFERENCES `character`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "valid_pool" CHECK("character_spell_pool"."slots_used" >= 0 AND "character_spell_pool"."spell_level" > 0)
);
--> statement-breakpoint
CREATE TABLE `character_training` (
	`character_id` text NOT NULL,
	`proficiency_id` text NOT NULL,
	`proficiency_rank` text DEFAULT 'none' NOT NULL,
	`source_entry_id` text,
	PRIMARY KEY(`character_id`, `proficiency_id`),
	FOREIGN KEY (`character_id`) REFERENCES `character`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "training_rank" CHECK("character_training"."proficiency_rank" IN ('none','half','proficient','expertise'))
);
--> statement-breakpoint
CREATE TABLE `character_wallet` (
	`character_id` text NOT NULL,
	`currency_id` text NOT NULL,
	`amount` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`character_id`, `currency_id`),
	FOREIGN KEY (`character_id`) REFERENCES `character`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "nonnegative_balance" CHECK("character_wallet"."amount" >= 0)
);
--> statement-breakpoint
-- Create a draft, add the six scores, then complete it.
CREATE TRIGGER character_start_draft BEFORE INSERT ON character
WHEN NEW.creation_status = 'completed'
BEGIN
  SELECT RAISE(ABORT, 'Create a draft before completing a character');
END;
--> statement-breakpoint
CREATE TRIGGER character_complete BEFORE UPDATE OF creation_status ON character
WHEN NEW.creation_status = 'completed' AND
  (SELECT count(*) FROM character_ability WHERE character_id = OLD.id) <> 6
BEGIN
  SELECT RAISE(ABORT, 'Six ability scores required');
END;
--> statement-breakpoint
CREATE TRIGGER character_lock_method BEFORE UPDATE ON character
WHEN OLD.creation_status = 'completed' AND
  (NEW.creation_status <> OLD.creation_status OR NEW.score_method IS NOT OLD.score_method)
BEGIN
  SELECT RAISE(ABORT, 'Completed creation settings are locked');
END;
--> statement-breakpoint
CREATE TRIGGER character_lock_base BEFORE UPDATE OF base_score, ability, character_id ON character_ability
WHEN EXISTS (SELECT 1 FROM character WHERE id = OLD.character_id AND creation_status = 'completed')
BEGIN
  SELECT RAISE(ABORT, 'Original ability scores are locked');
END;
--> statement-breakpoint
CREATE TRIGGER character_lock_insert BEFORE INSERT ON character_ability
WHEN EXISTS (SELECT 1 FROM character WHERE id = NEW.character_id AND creation_status = 'completed')
BEGIN
  SELECT RAISE(ABORT, 'Original ability scores are locked');
END;
--> statement-breakpoint
CREATE TRIGGER character_lock_delete BEFORE DELETE ON character_ability
WHEN EXISTS (SELECT 1 FROM character WHERE id = OLD.character_id AND creation_status = 'completed')
BEGIN
  SELECT RAISE(ABORT, 'Original ability scores are locked');
END;
