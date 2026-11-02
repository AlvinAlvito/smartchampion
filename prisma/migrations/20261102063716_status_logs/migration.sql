-- CreateTable
CREATE TABLE `status_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `entity` VARCHAR(20) NOT NULL,
    `action` VARCHAR(12) NOT NULL,
    `entityId` INTEGER NULL,
    `label` VARCHAR(160) NULL,
    `code` VARCHAR(40) NULL,
    `fromStatus` VARCHAR(20) NULL,
    `toStatus` VARCHAR(20) NULL,
    `fromNominal` INTEGER NULL,
    `toNominal` INTEGER NULL,
    `fromPaidAt` DATETIME(3) NULL,
    `toPaidAt` DATETIME(3) NULL,
    `actorId` INTEGER NULL,
    `actorName` VARCHAR(120) NULL,
    `source` VARCHAR(60) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `status_logs_createdAt_idx`(`createdAt`),
    INDEX `status_logs_entity_entityId_idx`(`entity`, `entityId`),
    INDEX `status_logs_actorId_idx`(`actorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `status_logs` ADD CONSTRAINT `status_logs_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
