-- Lets a mock exam use the questions of one category only. Empty means any category.
-- Additive only, and safe to run twice: the column is added only if it is missing.
SET @add_category_id = IF(
  EXISTS(
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'mock_exams' AND COLUMN_NAME = 'categoryId'
  ),
  'DO 0',
  'ALTER TABLE `mock_exams` ADD COLUMN `categoryId` VARCHAR(191) NULL'
);
PREPARE add_category_id FROM @add_category_id;
EXECUTE add_category_id;
DEALLOCATE PREPARE add_category_id;
