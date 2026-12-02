ALTER TABLE `messages` ADD `client_id` text;--> statement-breakpoint
ALTER TABLE `messages` ADD `email_error` text;--> statement-breakpoint
CREATE UNIQUE INDEX `messages_client_idx` ON `messages` (`conversation_id`,`client_id`);