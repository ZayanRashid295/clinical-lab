-- Records when a student finished a test. Empty for every existing test.
-- Additive only, and safe to run twice: the column is added only if it is missing.
SET @add_completed_at = IF(
  EXISTS(
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'question_papers' AND COLUMN_NAME = 'completedAt'
  ),
  'DO 0',
  'ALTER TABLE `question_papers` ADD COLUMN `completedAt` DATETIME(3) NULL'
);
PREPARE add_completed_at FROM @add_completed_at;
EXECUTE add_completed_at;
DEALLOCATE PREPARE add_completed_at;
