-- One row per uploaded question file, with what became of it.
-- Additive only: no existing table is altered.
CREATE TABLE IF NOT EXISTS `question_uploads` (
  `id` VARCHAR(191) NOT NULL,
  `sourceName` VARCHAR(255) NOT NULL,
  `questionCode` VARCHAR(64) NULL,
  `title` VARCHAR(500) NULL,
  `systemName` VARCHAR(191) NULL,
  `topicName` VARCHAR(255) NULL,
  `status` VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  `error` TEXT NULL,
  `warnings` JSON NULL,
  `attempts` INTEGER NOT NULL DEFAULT 0,
  `questionId` VARCHAR(191) NULL,
  `uploadedById` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `savedAt` DATETIME(3) NULL,
  PRIMARY KEY (`id`),
  INDEX `question_uploads_createdAt_idx` (`createdAt`),
  INDEX `question_uploads_status_createdAt_idx` (`status`, `createdAt`),
  INDEX `question_uploads_questionCode_idx` (`questionCode`),
  INDEX `question_uploads_uploadedById_idx` (`uploadedById`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
