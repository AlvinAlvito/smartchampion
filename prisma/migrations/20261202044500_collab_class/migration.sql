-- AlterTable
ALTER TABLE `products` ADD COLUMN `collabPricing` JSON NULL,
    MODIFY `type` ENUM('COC', 'PRIVATE', 'OTHER', 'COLLAB') NOT NULL DEFAULT 'COC';
