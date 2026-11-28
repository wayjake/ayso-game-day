ALTER TABLE `games` ADD `family_notes` text;--> statement-breakpoint
ALTER TABLE `games` ADD `arrive_minutes` integer;--> statement-breakpoint
ALTER TABLE `practices` ADD `arrive_minutes` integer;--> statement-breakpoint
ALTER TABLE `teams` ADD `game_arrive_minutes` integer;--> statement-breakpoint
ALTER TABLE `teams` ADD `practice_arrive_minutes` integer;