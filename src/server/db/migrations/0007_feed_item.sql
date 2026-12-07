CREATE TABLE `feed_item` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`source` text NOT NULL,
	`url` text NOT NULL,
	`feed_title` text NOT NULL,
	`feed_image_url` text,
	`published_at` text,
	`first_seen_at` text NOT NULL,
	`checked_at` text,
	`has_recipe` integer DEFAULT false NOT NULL,
	`preview` text,
	`hidden_at` text,
	FOREIGN KEY (`household_id`) REFERENCES `household`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `feed_item_url_unique` ON `feed_item` (`household_id`,`url`);