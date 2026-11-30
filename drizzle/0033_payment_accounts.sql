CREATE TABLE `payment_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`team_id` text NOT NULL,
	`provider` text NOT NULL,
	`handle` text NOT NULL,
	`name` text,
	`email_token` text,
	`created_by` text,
	`removed_at` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payment_accounts_email_token_unique` ON `payment_accounts` (`email_token`);--> statement-breakpoint
CREATE INDEX `payment_accounts_team_idx` ON `payment_accounts` (`team_id`);--> statement-breakpoint
ALTER TABLE `ledger_venmo_payments` ADD `provider` text DEFAULT 'venmo' NOT NULL;--> statement-breakpoint
ALTER TABLE `ledger_venmo_payments` ADD `account_id` text REFERENCES payment_accounts(id);