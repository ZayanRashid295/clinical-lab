-- Contact number and activity of the visitors who fill in the free sample form.
-- Additive only, and safe to run twice: columns are added only if they are missing.
SET @add_visitor_columns = IF(
  EXISTS(
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'marketing_demo_leads' AND COLUMN_NAME = 'phone'
  ),
  'DO 0',
  'ALTER TABLE `marketing_demo_leads`
     ADD COLUMN `phone` VARCHAR(25) NULL,
     ADD COLUMN `startedAt` DATETIME(3) NULL,
     ADD COLUMN `lastActiveAt` DATETIME(3) NULL,
     ADD COLUMN `finishedAt` DATETIME(3) NULL,
     ADD COLUMN `questionCount` INTEGER NOT NULL DEFAULT 0,
     ADD COLUMN `answeredCount` INTEGER NOT NULL DEFAULT 0,
     ADD COLUMN `correctCount` INTEGER NOT NULL DEFAULT 0'
);
PREPARE add_visitor_columns FROM @add_visitor_columns;
EXECUTE add_visitor_columns;
DEALLOCATE PREPARE add_visitor_columns;

-- One row per question a visitor was shown, answered or not.
CREATE TABLE IF NOT EXISTS `marketing_demo_answers` (
  `id` VARCHAR(191) NOT NULL,
  `leadId` VARCHAR(191) NOT NULL,
  `questionId` VARCHAR(191) NOT NULL,
  `questionCode` VARCHAR(64) NULL,
  `systemName` VARCHAR(191) NULL,
  `topicName` VARCHAR(255) NULL,
  `correctLabel` VARCHAR(4) NULL,
  `selected` VARCHAR(4) NULL,
  `isCorrect` BOOLEAN NULL,
  `seconds` INTEGER NULL,
  `answeredAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `marketing_demo_answers_leadId_questionId_key` (`leadId`, `questionId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
