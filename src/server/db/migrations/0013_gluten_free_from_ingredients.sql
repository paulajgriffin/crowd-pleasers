-- Gluten-free read from the ingredient list (design section 5, Tags, Diet; 2026-12-26). Until
-- now the app gave it only when a recipe's page said so. A dish given its tags before this is
-- run may be owed the tag, and `pnpm db:assign-tags` finds such a dish by when the household's
-- Gluten-free tag was made (server/tags.ts, glutenFreeSince). So that tag is marked as made now:
-- nothing shows a tag's time, and nothing else reads it. No table changes.
UPDATE `tag` SET `created_at` = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE `tag_group` = 'free' AND `key` = 'gluten-free';
