ALTER TABLE `song_field_values` ADD `user_selected_at` text;--> statement-breakpoint
ALTER TABLE `songs` ADD `sources_fetched_at` text;--> statement-breakpoint
ALTER TABLE `songs` ADD `sources_failures` text;