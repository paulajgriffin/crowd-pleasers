ALTER TABLE `dish` ADD `recipe` text;--> statement-breakpoint
-- Recipe text stored before 2026-11-10 becomes free-text instructions (design section 5, Recipes).
UPDATE `dish` SET `recipe` = json_object('@context', 'https://schema.org', '@type', 'Recipe', 'recipeInstructions', trim(`recipe_text`, char(32, 9, 10, 13))) WHERE trim(coalesce(`recipe_text`, ''), char(32, 9, 10, 13)) <> '';
