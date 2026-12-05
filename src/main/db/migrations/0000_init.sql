CREATE TABLE `ai_usage` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL,
	`feature` text NOT NULL,
	`song_id` text,
	`model` text NOT NULL,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`cache_write_5m_tokens` integer DEFAULT 0 NOT NULL,
	`cache_write_1h_tokens` integer DEFAULT 0 NOT NULL,
	`cache_read_tokens` integer DEFAULT 0 NOT NULL,
	`web_search_requests` integer DEFAULT 0 NOT NULL,
	`cost_usd` real NOT NULL,
	`pricing_version` text NOT NULL,
	`status` text NOT NULL,
	`locale` text NOT NULL,
	FOREIGN KEY (`song_id`) REFERENCES `songs`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "ai_usage_status_check" CHECK("ai_usage"."status" in ('ok', 'error')),
	CONSTRAINT "ai_usage_locale_check" CHECK("ai_usage"."locale" in ('es', 'en-GB'))
);
--> statement-breakpoint
CREATE INDEX `ai_usage_created_at_idx` ON `ai_usage` (`created_at`);--> statement-breakpoint
CREATE INDEX `ai_usage_song_id_idx` ON `ai_usage` (`song_id`);--> statement-breakpoint
CREATE INDEX `ai_usage_feature_locale_idx` ON `ai_usage` (`feature`,`locale`);--> statement-breakpoint
CREATE TABLE `api_cache` (
	`key` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`response` text NOT NULL,
	`fetched_at` text NOT NULL,
	`expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `api_cache_expires_at_idx` ON `api_cache` (`expires_at`);--> statement-breakpoint
CREATE TABLE `arrangements` (
	`id` text PRIMARY KEY NOT NULL,
	`song_id` text NOT NULL,
	`name` text NOT NULL,
	`origin` text NOT NULL,
	`imported_format` text,
	`document` text NOT NULL,
	`schema_version` integer NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`key_tonic` text,
	`key_mode` text,
	`tempo_bpm` real,
	`time_beats` integer,
	`time_beat_type` integer,
	`pending_drafts` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`song_id`) REFERENCES `songs`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "arrangements_origin_check" CHECK("arrangements"."origin" in ('created', 'imported')),
	CONSTRAINT "arrangements_imported_format_check" CHECK("arrangements"."imported_format" is null or "arrangements"."imported_format" in ('musicxml', 'midi'))
);
--> statement-breakpoint
CREATE INDEX `arrangements_song_id_idx` ON `arrangements` (`song_id`);--> statement-breakpoint
CREATE TABLE `midi_takes` (
	`id` text PRIMARY KEY NOT NULL,
	`arrangement_id` text NOT NULL,
	`number` integer NOT NULL,
	`mode` text NOT NULL,
	`recorded_at` text NOT NULL,
	`device_name` text,
	`events` text NOT NULL,
	`duration_ms` real,
	`grid_hint` text,
	`latency_comp_ms` real,
	`last_quantization` text,
	`complete` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`arrangement_id`) REFERENCES `arrangements`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "midi_takes_mode_check" CHECK("midi_takes"."mode" in ('metronome', 'free', 'import'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `midi_takes_arrangement_number_uq` ON `midi_takes` (`arrangement_id`,`number`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `song_field_values` (
	`id` text PRIMARY KEY NOT NULL,
	`song_id` text NOT NULL,
	`field` text NOT NULL,
	`value` text NOT NULL,
	`provenance_kind` text NOT NULL,
	`source_name` text,
	`source_url` text,
	`model` text,
	`citations` text,
	`confidence` real,
	`is_selected` integer DEFAULT false NOT NULL,
	`verified_at` text,
	`fetched_at` text NOT NULL,
	`ai_usage_id` text,
	`locale` text,
	FOREIGN KEY (`song_id`) REFERENCES `songs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`ai_usage_id`) REFERENCES `ai_usage`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "song_field_values_provenance_check" CHECK("song_field_values"."provenance_kind" in ('source', 'ai', 'user')),
	CONSTRAINT "song_field_values_confidence_check" CHECK("song_field_values"."confidence" is null or ("song_field_values"."confidence" >= 0 and "song_field_values"."confidence" <= 1)),
	CONSTRAINT "song_field_values_locale_check" CHECK("song_field_values"."locale" is null or "song_field_values"."locale" in ('es', 'en-GB'))
);
--> statement-breakpoint
CREATE INDEX `song_field_values_song_field_idx` ON `song_field_values` (`song_id`,`field`);--> statement-breakpoint
CREATE UNIQUE INDEX `song_field_values_selected_uq` ON `song_field_values` (`song_id`,`field`) WHERE "song_field_values"."is_selected" = 1;--> statement-breakpoint
CREATE TABLE `songs` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`artist` text,
	`album` text,
	`year` integer,
	`duration_ms` integer,
	`mbid` text,
	`title_norm` text NOT NULL,
	`artist_norm` text,
	`key_tonic` text,
	`key_mode` text,
	`tempo_bpm` real,
	`time_beats` integer,
	`time_beat_type` integer,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "songs_kind_check" CHECK("songs"."kind" in ('cover', 'original'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `songs_mbid_unique` ON `songs` (`mbid`);--> statement-breakpoint
CREATE INDEX `songs_title_artist_norm_idx` ON `songs` (`title_norm`,`artist_norm`);