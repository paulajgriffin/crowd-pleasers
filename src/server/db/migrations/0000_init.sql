CREATE TABLE `cook` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`dish_id` text NOT NULL,
	`date` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`household_id`) REFERENCES `household`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`dish_id`) REFERENCES `dish`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cook_dish_date_unique` ON `cook` (`dish_id`,`date`);--> statement-breakpoint
CREATE INDEX `cook_household_date_idx` ON `cook` (`household_id`,`date`);--> statement-breakpoint
CREATE TABLE `dish` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`link_url` text,
	`cookbook_title` text,
	`cookbook_page` text,
	`recipe_text` text,
	`notes` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`household_id`) REFERENCES `household`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `dish_name_unique` ON `dish` (`household_id`,`name_key`);--> statement-breakpoint
CREATE TABLE `feedback` (
	`cook_id` text NOT NULL,
	`person_id` text NOT NULL,
	`stars` integer,
	`comment` text DEFAULT '' NOT NULL,
	`made_it` integer DEFAULT false NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`cook_id`, `person_id`),
	FOREIGN KEY (`cook_id`) REFERENCES `cook`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`person_id`) REFERENCES `person`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "feedback_stars_range" CHECK("feedback"."stars" IS NULL OR "feedback"."stars" BETWEEN 1 AND 5)
);
--> statement-breakpoint
CREATE INDEX `feedback_person_idx` ON `feedback` (`person_id`);--> statement-breakpoint
CREATE TABLE `household` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`timezone` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `person` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`name` text NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`household_id`) REFERENCES `household`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `person_household_idx` ON `person` (`household_id`);--> statement-breakpoint
CREATE TABLE `photo` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`cook_id` text,
	`dish_id` text,
	`source_url` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`household_id`) REFERENCES `household`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cook_id`) REFERENCES `cook`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`dish_id`) REFERENCES `dish`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "photo_one_owner" CHECK(("photo"."cook_id" IS NULL) <> ("photo"."dish_id" IS NULL))
);
--> statement-breakpoint
CREATE INDEX `photo_cook_idx` ON `photo` (`cook_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `photo_one_per_dish` ON `photo` (`dish_id`) WHERE "photo"."dish_id" IS NOT NULL;