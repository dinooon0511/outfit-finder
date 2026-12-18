CREATE TABLE `garbage` (
	`obj` text PRIMARY KEY NOT NULL,
	`due` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `cleanup` ON `garbage` (`due`);--> statement-breakpoint
CREATE TABLE `members` (
	`id` text PRIMARY KEY NOT NULL,
	`until` integer NOT NULL,
	`trial` integer NOT NULL,
	`rev` integer NOT NULL,
	`obj` text,
	`last` text
);
--> statement-breakpoint
CREATE INDEX `due` ON `members` (`until`);