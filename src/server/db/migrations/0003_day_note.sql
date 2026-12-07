CREATE TABLE `day_note` (
	`household_id` text NOT NULL,
	`date` text NOT NULL,
	`text` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`household_id`, `date`),
	FOREIGN KEY (`household_id`) REFERENCES `household`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "day_note_text_length" CHECK(length("day_note"."text") BETWEEN 1 AND 80)
);
