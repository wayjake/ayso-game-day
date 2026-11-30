CREATE TABLE `lead_outbox` (
	`id` text PRIMARY KEY NOT NULL,
	`payload` text NOT NULL,
	`ip_hash` text,
	`submitted_at` text NOT NULL,
	`forwarded_at` text,
	`attempts` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `lead_outbox_ip_idx` ON `lead_outbox` (`ip_hash`,`submitted_at`);