CREATE TABLE `device` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`first_seen_at` text NOT NULL,
	`last_seen_at` text NOT NULL,
	`user_agent` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`household_id`) REFERENCES `household`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `usage_event` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`event_time` integer NOT NULL,
	`event_utc_offset_min` integer NOT NULL,
	`event_dt_local` text NOT NULL,
	`name` text NOT NULL,
	`source` text NOT NULL,
	`app_version` text NOT NULL,
	`action_id` text,
	`device_id` text,
	`person_id` text,
	`layout` text,
	`screen` text,
	`dish_id` text,
	`cook_id` text,
	`plan_dt_local` text,
	`subject_person_id` text,
	`detail` text DEFAULT '{}' NOT NULL,
	FOREIGN KEY (`household_id`) REFERENCES `household`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "usage_event_source" CHECK("usage_event"."source" IN ('server', 'device'))
);
--> statement-breakpoint
CREATE INDEX `usage_event_time_idx` ON `usage_event` (`event_time`);--> statement-breakpoint
CREATE INDEX `usage_event_name_idx` ON `usage_event` (`name`);