-- Lets one product belong to several categories.
-- Additive only: no existing table or row is changed.
CREATE TABLE IF NOT EXISTS `product_categories` (
  `productId` VARCHAR(191) NOT NULL,
  `categoryId` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`productId`, `categoryId`),
  INDEX `product_categories_categoryId_idx` (`categoryId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
