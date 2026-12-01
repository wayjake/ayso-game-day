CREATE TABLE `tournament_files` (
	`id` text PRIMARY KEY NOT NULL,
	`team_id` text NOT NULL,
	`tournament_id` text NOT NULL,
	`file_key` text NOT NULL,
	`url` text NOT NULL,
	`name` text NOT NULL,
	`size` integer DEFAULT 0 NOT NULL,
	`type` text DEFAULT '' NOT NULL,
	`uploaded_by` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`tournament_id`) REFERENCES `tournaments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`uploaded_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `tournament_files_tournament_idx` ON `tournament_files` (`tournament_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `tournament_files_key_idx` ON `tournament_files` (`file_key`);