CREATE TABLE `dish_tag` (
	`dish_id` text NOT NULL,
	`tag_id` text NOT NULL,
	PRIMARY KEY(`dish_id`, `tag_id`),
	FOREIGN KEY (`dish_id`) REFERENCES `dish`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `tag`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `dish_tag_tag_idx` ON `dish_tag` (`tag_id`);--> statement-breakpoint
CREATE TABLE `tag` (
	`id` text PRIMARY KEY NOT NULL,
	`household_id` text NOT NULL,
	`tag_group` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`key` text,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`household_id`) REFERENCES `household`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "tag_group_known" CHECK("tag"."tag_group" IN ('main', 'kind', 'effort', 'free', 'occasion', 'ours'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tag_name_unique` ON `tag` (`household_id`,`name_key`);--> statement-breakpoint
ALTER TABLE `dish` ADD `tags_assigned_at` text;--> statement-breakpoint
-- The starter list of tags (shared/tags.ts, STARTER_TAGS) for each household there already is.
-- A household made later gets it from ensureHousehold. tests/server/tags.test.ts checks the two agree.
INSERT INTO `tag` (`id`, `household_id`, `tag_group`, `name`, `name_key`, `key`, `position`, `created_at`)
SELECT lower(hex(randomblob(16))), h.`id`, s.column1, s.column2, s.column3, s.column4, s.column5, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM `household` h, (VALUES
	('main', 'Chicken', 'chicken', 'chicken', 0),
	('main', 'Turkey', 'turkey', 'turkey', 1),
	('main', 'Beef', 'beef', 'beef', 2),
	('main', 'Pork', 'pork', 'pork', 3),
	('main', 'Lamb', 'lamb', 'lamb', 4),
	('main', 'Fish and seafood', 'fish and seafood', 'fish', 5),
	('main', 'Eggs', 'eggs', 'eggs', 6),
	('main', 'Beans and lentils', 'beans and lentils', 'beans', 7),
	('main', 'Tofu', 'tofu', 'tofu', 8),
	('main', 'Vegetables', 'vegetables', 'vegetables', 9),
	('kind', 'Soup or stew', 'soup or stew', 'soup', 0),
	('kind', 'Pasta and noodles', 'pasta and noodles', 'pasta', 1),
	('kind', 'Rice and grains', 'rice and grains', 'rice', 2),
	('kind', 'Salad', 'salad', 'salad', 3),
	('kind', 'Sandwiches and burgers', 'sandwiches and burgers', 'sandwich', 4),
	('kind', 'Pizza and flatbread', 'pizza and flatbread', 'pizza', 5),
	('kind', 'Tacos', 'tacos', 'tacos', 6),
	('kind', 'Curry', 'curry', 'curry', 7),
	('kind', 'Casserole', 'casserole', 'casserole', 8),
	('effort', 'Quick', 'quick', 'quick', 0),
	('effort', 'Hands-off', 'hands-off', 'hands-off', 1),
	('effort', 'Project', 'project', 'project', 2),
	('effort', 'Start the day before', 'start the day before', 'ahead', 3),
	('free', 'Dairy-free', 'dairy-free', 'dairy-free', 0),
	('occasion', 'Thanksgiving', 'thanksgiving', 'thanksgiving', 0),
	('occasion', 'Christmas', 'christmas', 'christmas', 1),
	('occasion', 'Party', 'party', 'party', 2),
	('occasion', 'Summer', 'summer', 'summer', 3),
	('ours', 'Kids'' pick', 'kids'' pick', 'kids-pick', 0),
	('ours', 'Company-worthy', 'company-worthy', 'company-worthy', 1),
	('ours', 'Freezes well', 'freezes well', 'freezes-well', 2),
	('ours', 'Make-ahead', 'make-ahead', 'make-ahead', 3),
	('ours', 'Sick-day food', 'sick-day food', 'sick-day', 4)
) s;
