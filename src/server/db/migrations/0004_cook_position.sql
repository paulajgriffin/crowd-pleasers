ALTER TABLE `cook` ADD `position` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Existing days keep the order their dishes were added (design 6.1).
UPDATE `cook` SET `position` = (
	SELECT count(*) FROM `cook` AS `other`
	WHERE `other`.`household_id` = `cook`.`household_id`
		AND `other`.`date` = `cook`.`date`
		AND (`other`.`created_at` < `cook`.`created_at`
			OR (`other`.`created_at` = `cook`.`created_at` AND `other`.`id` < `cook`.`id`))
);
