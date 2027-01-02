-- The personal AI tutor: what a reply shows besides its text (charts, practice, sources),
-- and the search index over the explanations. Additive only, and safe to run twice.
-- The index is a copy made from the questions; the questions themselves are not touched.
SET @add_tutor_attachments = IF(
  EXISTS(
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_tutor_messages' AND COLUMN_NAME = 'attachments'
  ),
  'DO 0',
  'ALTER TABLE `ai_tutor_messages` ADD COLUMN `attachments` JSON NULL'
);
PREPARE add_tutor_attachments FROM @add_tutor_attachments;
EXECUTE add_tutor_attachments;
DEALLOCATE PREPARE add_tutor_attachments;

CREATE TABLE IF NOT EXISTS `ai_tutor_passages` (
  `id` VARCHAR(191) NOT NULL,
  `questionId` VARCHAR(191) NOT NULL,
  `position` INTEGER NOT NULL,
  `aboutAnswer` BOOLEAN NOT NULL DEFAULT false,
  `text` TEXT NOT NULL,
  `hash` CHAR(64) NOT NULL,
  `embedding` MEDIUMBLOB NULL,
  `embeddingModel` VARCHAR(80) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `ai_tutor_passages_questionId_position_key`(`questionId`, `position`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
