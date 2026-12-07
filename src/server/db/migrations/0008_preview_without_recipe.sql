-- Discover keeps only a new recipe's name and image for its card; the recipe
-- is read again when someone saves it (design section 5, revised 2026-11-15).
UPDATE `feed_item` SET `preview` = json_remove(`preview`, '$.recipe') WHERE `preview` IS NOT NULL;
