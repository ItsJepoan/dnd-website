CREATE TABLE `choice_option` (
	`source` text NOT NULL,
	`slot` text NOT NULL,
	`target` text NOT NULL,
	`level` integer DEFAULT 1 NOT NULL,
	PRIMARY KEY(`source`, `slot`, `target`),
	FOREIGN KEY (`source`) REFERENCES `entry`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`target`) REFERENCES `entry`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `entry` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`summary` text NOT NULL,
	`data` text DEFAULT '{}' NOT NULL,
	CONSTRAINT "valid_data" CHECK(json_valid("entry"."data"))
);
--> statement-breakpoint
CREATE TABLE `entry_grant` (
	`source` text NOT NULL,
	`target` text NOT NULL,
	`level` integer DEFAULT 1 NOT NULL,
	PRIMARY KEY(`source`, `target`, `level`),
	FOREIGN KEY (`source`) REFERENCES `entry`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`target`) REFERENCES `entry`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "valid_grant" CHECK("entry_grant"."source" != "entry_grant"."target" AND "entry_grant"."level" BETWEEN 1 AND 20)
);
--> statement-breakpoint
CREATE TABLE `kit_item` (
	`kit_id` text NOT NULL,
	`item_id` text NOT NULL,
	`quantity` integer NOT NULL,
	PRIMARY KEY(`kit_id`, `item_id`),
	FOREIGN KEY (`kit_id`) REFERENCES `entry`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`item_id`) REFERENCES `entry`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "positive_quantity" CHECK("kit_item"."quantity">0)
);
--> statement-breakpoint
CREATE TABLE `class_level` (
	`class_id` text NOT NULL,
	`level` integer NOT NULL,
	`xp` integer NOT NULL,
	`proficiency` integer NOT NULL,
	`data` text NOT NULL,
	PRIMARY KEY(`class_id`, `level`),
	FOREIGN KEY (`class_id`) REFERENCES `entry`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "level_range" CHECK("class_level"."level" BETWEEN 1 AND 20 AND json_valid("class_level"."data"))
);
