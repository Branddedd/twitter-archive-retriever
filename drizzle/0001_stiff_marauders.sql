CREATE TABLE `archive_jobs` (
	`id` varchar(32) NOT NULL,
	`handle` varchar(15) NOT NULL,
	`profileUrl` varchar(255) NOT NULL,
	`manusTaskId` varchar(64) NOT NULL,
	`status` enum('running','waiting','completed','failed') NOT NULL DEFAULT 'running',
	`statusMessage` text,
	`errorMessage` text,
	`resultJson` longtext,
	`lastPolledAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `archive_jobs_id` PRIMARY KEY(`id`),
	CONSTRAINT `archive_jobs_manusTaskId_unique` UNIQUE(`manusTaskId`)
);
