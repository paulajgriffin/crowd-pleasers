CREATE TABLE `site` (
	`household_id` text NOT NULL,
	`host` text NOT NULL,
	`icon_id` text,
	`checked_at` text NOT NULL,
	PRIMARY KEY(`household_id`, `host`),
	FOREIGN KEY (`household_id`) REFERENCES `household`(`id`) ON UPDATE no action ON DELETE no action
);
