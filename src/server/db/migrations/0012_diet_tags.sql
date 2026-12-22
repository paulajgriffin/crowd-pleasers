-- The Diet group (design section 5, Tags, Diet; 2026-12-22). The group keeps its stored name,
-- 'free' ("Free of" until then), so no table changes: this only gives each household there
-- already is the four new starter tags beside Dairy-free. A household made later gets them from
-- ensureHousehold. tests/server/tags.test.ts checks the list here agrees with shared/tags.ts.

-- A tag the household already added to the group under one of the new names becomes that starter tag.
UPDATE `tag` SET `key` = `name_key`
WHERE `tag_group` = 'free' AND `key` IS NULL
	AND `name_key` IN ('vegan', 'vegetarian', 'pescatarian', 'gluten-free');--> statement-breakpoint
-- The household's own tags in the group come after the five.
UPDATE `tag` SET `position` = `position` + 5
WHERE `tag_group` = 'free'
	AND (`key` IS NULL OR `key` NOT IN ('vegan', 'vegetarian', 'pescatarian', 'dairy-free', 'gluten-free'));--> statement-breakpoint
UPDATE `tag` SET `position` = CASE `key`
	WHEN 'vegan' THEN 0 WHEN 'vegetarian' THEN 1 WHEN 'pescatarian' THEN 2 WHEN 'dairy-free' THEN 3 ELSE 4 END
WHERE `tag_group` = 'free'
	AND `key` IN ('vegan', 'vegetarian', 'pescatarian', 'dairy-free', 'gluten-free');--> statement-breakpoint
-- OR IGNORE: a name the household already has, in this group or another, is left as it is.
INSERT OR IGNORE INTO `tag` (`id`, `household_id`, `tag_group`, `name`, `name_key`, `key`, `position`, `created_at`)
SELECT lower(hex(randomblob(16))), h.`id`, 'free', s.column1, s.column2, s.column3, s.column4, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM `household` h, (VALUES
	('Vegan', 'vegan', 'vegan', 0),
	('Vegetarian', 'vegetarian', 'vegetarian', 1),
	('Pescatarian', 'pescatarian', 'pescatarian', 2),
	('Gluten-free', 'gluten-free', 'gluten-free', 4)
) s;
