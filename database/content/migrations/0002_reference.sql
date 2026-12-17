CREATE TABLE `article` (
	`id` text PRIMARY KEY NOT NULL,
	`edition` integer NOT NULL,
	`section` text NOT NULL,
	`name` text NOT NULL,
	`source` text NOT NULL,
	`page` integer,
	`topic` text NOT NULL,
	`summary` text NOT NULL,
	`detail` text NOT NULL,
	FOREIGN KEY (`source`) REFERENCES `reference_source`(`code`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "article_edition" CHECK("article"."edition" IN (2014,2024)),
	CONSTRAINT "article_detail" CHECK(json_valid("article"."detail"))
);
--> statement-breakpoint
CREATE INDEX `article_directory` ON `article` (`edition`,`section`,`name`);--> statement-breakpoint
CREATE TABLE `reference_source` (
	`code` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`url` text NOT NULL
);
