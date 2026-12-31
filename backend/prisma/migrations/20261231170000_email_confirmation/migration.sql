-- When a user confirmed their e-mail address, and when the link was last sent.
-- Additive only, and safe to run twice: columns are added only if they are missing.
SET @add_email_columns = IF(
  EXISTS(
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'emailVerifiedAt'
  ),
  'DO 0',
  'ALTER TABLE `users`
     ADD COLUMN `emailVerifiedAt` DATETIME(3) NULL,
     ADD COLUMN `emailConfirmSentAt` DATETIME(3) NULL'
);
PREPARE add_email_columns FROM @add_email_columns;
EXECUTE add_email_columns;
DEALLOCATE PREPARE add_email_columns;
