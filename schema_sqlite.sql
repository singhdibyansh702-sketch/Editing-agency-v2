-- Video Editing Agency Management System
-- Relational SQLite Schema (Matching MySQL 8.0 DDL)
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS `users` (
  `id` TEXT PRIMARY KEY,
  `email` TEXT NOT NULL UNIQUE,
  `password_hash` TEXT NOT NULL,
  `name` TEXT NOT NULL,
  `role` TEXT NOT NULL CHECK(`role` IN ('ADMIN', 'EDITOR', 'CLIENT')),
  `status` TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(`status` IN ('ACTIVE', 'INACTIVE')),
  `created_at` TEXT NOT NULL DEFAULT (datetime('now')),
  `updated_at` TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS `idx_users_role` ON `users` (`role`);
CREATE INDEX IF NOT EXISTS `idx_users_status` ON `users` (`status`);

CREATE TABLE IF NOT EXISTS `client_profiles` (
  `id` TEXT PRIMARY KEY,
  `user_id` TEXT NOT NULL UNIQUE,
  `phone` TEXT DEFAULT NULL,
  `company_name` TEXT DEFAULT NULL,
  `notes` TEXT DEFAULT NULL,
  `created_at` TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS `editor_profiles` (
  `id` TEXT PRIMARY KEY,
  `user_id` TEXT NOT NULL UNIQUE,
  `phone` TEXT DEFAULT NULL,
  `skills` TEXT DEFAULT NULL,
  `experience` TEXT DEFAULT NULL,
  `portfolio_link` TEXT DEFAULT NULL,
  `payment_rate` REAL NOT NULL DEFAULT 0.00,
  `internal_notes` TEXT DEFAULT NULL,
  `created_at` TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS `projects` (
  `id` TEXT PRIMARY KEY,
  `project_code` TEXT NOT NULL UNIQUE,
  `title` TEXT NOT NULL,
  `description` TEXT DEFAULT NULL,
  `video_type` TEXT NOT NULL,
  `editing_requirements` TEXT DEFAULT NULL,
  `reference_link` TEXT DEFAULT NULL,
  `spec_doc_url` TEXT DEFAULT NULL,
  `currency` TEXT NOT NULL DEFAULT 'USD',
  `client_budget` REAL DEFAULT NULL,
  `client_price` REAL NOT NULL DEFAULT 0.00,
  `admin_quote_note` TEXT DEFAULT NULL,
  `client_id` TEXT NOT NULL,
  `editor_id` TEXT DEFAULT NULL,
  `editor_payment` REAL NOT NULL DEFAULT 0.00,
  `status` TEXT NOT NULL DEFAULT 'Pending Approval',
  `deadline` TEXT DEFAULT NULL,
  `start_date` TEXT DEFAULT NULL,
  `final_delivery_link` TEXT DEFAULT NULL,
  `client_approved_at` TEXT DEFAULT NULL,
  `client_revision_notes` TEXT DEFAULT NULL,
  `advance_payment_status` TEXT NOT NULL DEFAULT 'NONE',
  `created_at` TEXT NOT NULL DEFAULT (datetime('now')),
  `updated_at` TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (`client_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  FOREIGN KEY (`editor_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS `idx_projects_status` ON `projects` (`status`);
CREATE INDEX IF NOT EXISTS `idx_projects_client_id` ON `projects` (`client_id`);
CREATE INDEX IF NOT EXISTS `idx_projects_editor_id` ON `projects` (`editor_id`);

CREATE TABLE IF NOT EXISTS `project_submissions` (
  `id` TEXT PRIMARY KEY,
  `project_id` TEXT NOT NULL,
  `editor_id` TEXT NOT NULL,
  `submission_link` TEXT NOT NULL,
  `notes` TEXT DEFAULT NULL,
  `version` INTEGER NOT NULL DEFAULT 1,
  `status` TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
  `created_at` TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE,
  FOREIGN KEY (`editor_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS `idx_submissions_project` ON `project_submissions` (`project_id`);
CREATE INDEX IF NOT EXISTS `idx_submissions_editor` ON `project_submissions` (`editor_id`);

CREATE TABLE IF NOT EXISTS `payments` (
  `id` TEXT PRIMARY KEY,
  `project_id` TEXT NOT NULL,
  `type` TEXT NOT NULL,
  `amount` REAL NOT NULL,
  `currency` TEXT NOT NULL DEFAULT 'USD',
  `payment_method` TEXT NOT NULL,
  `payment_date` TEXT NOT NULL,
  `reference_id` TEXT DEFAULT NULL,
  `notes` TEXT DEFAULT NULL,
  `status` TEXT NOT NULL DEFAULT 'VERIFIED',
  `payer_user_id` TEXT DEFAULT NULL,
  `receipt_url` TEXT DEFAULT NULL,
  `deduction_amount` REAL NOT NULL DEFAULT 0.00,
  `deduction_reason` TEXT DEFAULT NULL,
  `verified_at` TEXT DEFAULT NULL,
  `verified_by` TEXT DEFAULT NULL,
  `created_at` TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS `idx_payments_project` ON `payments` (`project_id`);
CREATE INDEX IF NOT EXISTS `idx_payments_type` ON `payments` (`type`);

CREATE TABLE IF NOT EXISTS `notifications` (
  `id` TEXT PRIMARY KEY,
  `user_id` TEXT NOT NULL,
  `title` TEXT NOT NULL,
  `message` TEXT NOT NULL,
  `link` TEXT DEFAULT NULL,
  `is_read` INTEGER NOT NULL DEFAULT 0,
  `type` TEXT NOT NULL DEFAULT 'INFO',
  `created_at` TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS `idx_notifications_user` ON `notifications` (`user_id`);
CREATE INDEX IF NOT EXISTS `idx_notifications_read` ON `notifications` (`is_read`);

CREATE TABLE IF NOT EXISTS `direct_messages` (
  `id` TEXT PRIMARY KEY,
  `sender_id` TEXT NOT NULL,
  `receiver_id` TEXT NOT NULL,
  `project_id` TEXT DEFAULT NULL,
  `message` TEXT NOT NULL,
  `is_read` INTEGER NOT NULL DEFAULT 0,
  `created_at` TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (`sender_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  FOREIGN KEY (`receiver_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS `idx_dm_sender` ON `direct_messages` (`sender_id`);
CREATE INDEX IF NOT EXISTS `idx_dm_receiver` ON `direct_messages` (`receiver_id`);
CREATE INDEX IF NOT EXISTS `idx_dm_project` ON `direct_messages` (`project_id`);

CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` TEXT PRIMARY KEY,
  `user_id` TEXT DEFAULT NULL,
  `action` TEXT NOT NULL,
  `resource_type` TEXT NOT NULL,
  `resource_id` TEXT DEFAULT NULL,
  `details` TEXT DEFAULT NULL,
  `ip_address` TEXT DEFAULT NULL,
  `created_at` TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS `idx_audit_user` ON `audit_logs` (`user_id`);
CREATE INDEX IF NOT EXISTS `idx_audit_action` ON `audit_logs` (`action`);

-- CineFlow Creative Showcase Tables
CREATE TABLE IF NOT EXISTS `portfolio_items` (
  `id` TEXT PRIMARY KEY,
  `editor_id` TEXT NOT NULL,
  `title` TEXT NOT NULL,
  `description` TEXT DEFAULT NULL,
  `category` TEXT NOT NULL,
  `editing_style` TEXT NOT NULL,
  `video_url` TEXT NOT NULL,
  `video_storage_path` TEXT DEFAULT NULL,
  `thumbnail_url` TEXT DEFAULT NULL,
  `tags` TEXT DEFAULT NULL,
  `software_used` TEXT DEFAULT NULL,
  `approval_status` TEXT NOT NULL DEFAULT 'Pending Review',
  `admin_review_notes` TEXT DEFAULT NULL,
  `created_at` TEXT NOT NULL DEFAULT (datetime('now')),
  `updated_at` TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (`editor_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS `idx_portfolio_editor` ON `portfolio_items` (`editor_id`);
CREATE INDEX IF NOT EXISTS `idx_portfolio_status` ON `portfolio_items` (`approval_status`);
CREATE INDEX IF NOT EXISTS `idx_portfolio_category` ON `portfolio_items` (`category`);
CREATE INDEX IF NOT EXISTS `idx_portfolio_style` ON `portfolio_items` (`editing_style`);

CREATE TABLE IF NOT EXISTS `showcase_requests` (
  `id` TEXT PRIMARY KEY,
  `client_id` TEXT NOT NULL,
  `portfolio_item_id` TEXT NOT NULL,
  `title` TEXT NOT NULL,
  `description` TEXT NOT NULL,
  `deadline` TEXT DEFAULT NULL,
  `additional_instructions` TEXT DEFAULT NULL,
  `reference_link` TEXT DEFAULT NULL,
  `status` TEXT NOT NULL DEFAULT 'Pending Admin Review',
  `converted_project_id` TEXT DEFAULT NULL,
  `admin_notes` TEXT DEFAULT NULL,
  `created_at` TEXT NOT NULL DEFAULT (datetime('now')),
  `updated_at` TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (`client_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  FOREIGN KEY (`portfolio_item_id`) REFERENCES `portfolio_items` (`id`) ON DELETE CASCADE,
  FOREIGN KEY (`converted_project_id`) REFERENCES `projects` (`id`) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS `idx_showcase_client` ON `showcase_requests` (`client_id`);
CREATE INDEX IF NOT EXISTS `idx_showcase_portfolio` ON `showcase_requests` (`portfolio_item_id`);
CREATE INDEX IF NOT EXISTS `idx_showcase_status` ON `showcase_requests` (`status`);

-- ========================================================
-- CineFlow Multi-Service Agency Architecture Extensions (SQLite)
-- ========================================================

-- Table 12: services
CREATE TABLE IF NOT EXISTS `services` (
  `id` TEXT PRIMARY KEY,
  `code` TEXT NOT NULL UNIQUE,
  `name` TEXT NOT NULL,
  `description` TEXT DEFAULT NULL,
  `icon` TEXT NOT NULL DEFAULT 'folder',
  `status` TEXT NOT NULL DEFAULT 'ACTIVE',
  `created_at` TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Table 13: service_packages
CREATE TABLE IF NOT EXISTS `service_packages` (
  `id` TEXT PRIMARY KEY,
  `service_id` TEXT NOT NULL,
  `title` TEXT NOT NULL,
  `description` TEXT DEFAULT NULL,
  `base_price_usd` REAL NOT NULL DEFAULT 0.00,
  `base_price_inr` REAL NOT NULL DEFAULT 0.00,
  `estimated_delivery_days` INTEGER NOT NULL DEFAULT 3,
  `is_popular` INTEGER NOT NULL DEFAULT 0,
  `status` TEXT NOT NULL DEFAULT 'ACTIVE',
  `created_at` TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (`service_id`) REFERENCES `services` (`id`) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS `idx_pkg_service` ON `service_packages` (`service_id`);

-- Table 14: user_skills
CREATE TABLE IF NOT EXISTS `user_skills` (
  `id` TEXT PRIMARY KEY,
  `user_id` TEXT NOT NULL,
  `service_code` TEXT NOT NULL,
  `proficiency_level` TEXT NOT NULL DEFAULT 'MID',
  `custom_rate_usd` REAL DEFAULT NULL,
  `custom_rate_inr` REAL DEFAULT NULL,
  `created_at` TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (`user_id`, `service_code`),
  FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
);

-- Table 15: video_project_details
CREATE TABLE IF NOT EXISTS `video_project_details` (
  `project_id` TEXT PRIMARY KEY,
  `aspect_ratio` TEXT NOT NULL DEFAULT '16:9',
  `target_duration` TEXT DEFAULT NULL,
  `raw_footage_url` TEXT DEFAULT NULL,
  `audio_specs` TEXT DEFAULT '-14 LUFS standard broadcast',
  `captions_required` INTEGER NOT NULL DEFAULT 1,
  FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE
);

-- Table 16: website_project_details
CREATE TABLE IF NOT EXISTS `website_project_details` (
  `project_id` TEXT PRIMARY KEY,
  `website_type` TEXT NOT NULL,
  `page_count` INTEGER NOT NULL DEFAULT 1,
  `tech_stack` TEXT DEFAULT 'React, Node.js, Tailwind CSS',
  `figma_url` TEXT DEFAULT NULL,
  `content_provided` TEXT NOT NULL DEFAULT 'CLIENT_PROVIDED',
  `domain_name` TEXT DEFAULT NULL,
  `domain_status` TEXT NOT NULL DEFAULT 'ALREADY_OWNED',
  `hosting_provider` TEXT DEFAULT 'Vercel / Cloudflare',
  `repository_url` TEXT DEFAULT NULL,
  `staging_url` TEXT DEFAULT NULL,
  `production_url` TEXT DEFAULT NULL,
  FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE
);

-- Table 17: thumbnail_project_details
CREATE TABLE IF NOT EXISTS `thumbnail_project_details` (
  `project_id` TEXT PRIMARY KEY,
  `thumbnail_type` TEXT NOT NULL,
  `quantity` INTEGER NOT NULL DEFAULT 1,
  `title_hook_text` TEXT NOT NULL,
  `brand_guidelines_url` TEXT DEFAULT NULL,
  `source_assets_url` TEXT DEFAULT NULL,
  `target_dimensions` TEXT NOT NULL DEFAULT '1280x720',
  `ab_testing_variations` INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE
);

-- Table 18: social_media_contracts
CREATE TABLE IF NOT EXISTS `social_media_contracts` (
  `id` TEXT PRIMARY KEY,
  `project_id` TEXT NOT NULL,
  `client_id` TEXT NOT NULL,
  `billing_interval` TEXT NOT NULL DEFAULT 'MONTHLY',
  `monthly_fee` REAL NOT NULL DEFAULT 0.00,
  `currency` TEXT NOT NULL DEFAULT 'USD',
  `start_date` TEXT NOT NULL,
  `next_billing_date` TEXT NOT NULL,
  `contract_status` TEXT NOT NULL DEFAULT 'ACTIVE',
  `quota_static_posts` INTEGER NOT NULL DEFAULT 12,
  `quota_video_reels` INTEGER NOT NULL DEFAULT 4,
  `quota_stories` INTEGER NOT NULL DEFAULT 8,
  `target_platforms` TEXT NOT NULL DEFAULT 'Instagram, LinkedIn, YouTube',
  `brand_voice_notes` TEXT DEFAULT NULL,
  `created_at` TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE,
  FOREIGN KEY (`client_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS `idx_smc_client` ON `social_media_contracts` (`client_id`);
CREATE INDEX IF NOT EXISTS `idx_smc_project` ON `social_media_contracts` (`project_id`);

-- Table 19: content_calendars
CREATE TABLE IF NOT EXISTS `content_calendars` (
  `id` TEXT PRIMARY KEY,
  `contract_id` TEXT NOT NULL,
  `month` INTEGER NOT NULL,
  `year` INTEGER NOT NULL,
  `status` TEXT NOT NULL DEFAULT 'PLANNING',
  `created_at` TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (`contract_id`, `month`, `year`),
  FOREIGN KEY (`contract_id`) REFERENCES `social_media_contracts` (`id`) ON DELETE CASCADE
);

-- Table 20: content_items
CREATE TABLE IF NOT EXISTS `content_items` (
  `id` TEXT PRIMARY KEY,
  `calendar_id` TEXT NOT NULL,
  `title` TEXT NOT NULL,
  `platform` TEXT NOT NULL,
  `post_type` TEXT NOT NULL,
  `caption` TEXT DEFAULT NULL,
  `hashtags` TEXT DEFAULT NULL,
  `media_asset_url` TEXT DEFAULT NULL,
  `scheduled_date` TEXT NOT NULL,
  `status` TEXT NOT NULL DEFAULT 'DRAFT',
  `client_feedback` TEXT DEFAULT NULL,
  `created_at` TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (`calendar_id`) REFERENCES `content_calendars` (`id`) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS `idx_ci_calendar` ON `content_items` (`calendar_id`);
CREATE INDEX IF NOT EXISTS `idx_ci_status` ON `content_items` (`status`);

-- Table 21: project_deliverables
CREATE TABLE IF NOT EXISTS `project_deliverables` (
  `id` TEXT PRIMARY KEY,
  `project_id` TEXT NOT NULL,
  `author_user_id` TEXT NOT NULL,
  `version_number` INTEGER NOT NULL DEFAULT 1,
  `deliverable_type` TEXT NOT NULL,
  `primary_url` TEXT NOT NULL,
  `preview_thumbnail_url` TEXT DEFAULT NULL,
  `notes` TEXT DEFAULT NULL,
  `approval_status` TEXT NOT NULL DEFAULT 'PENDING_ADMIN',
  `created_at` TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE,
  FOREIGN KEY (`author_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS `idx_pd_project` ON `project_deliverables` (`project_id`);

-- Table 22: invoices
CREATE TABLE IF NOT EXISTS `invoices` (
  `id` TEXT PRIMARY KEY,
  `invoice_number` TEXT NOT NULL UNIQUE,
  `project_id` TEXT NOT NULL,
  `client_id` TEXT NOT NULL,
  `amount` REAL NOT NULL,
  `currency` TEXT NOT NULL DEFAULT 'USD',
  `status` TEXT NOT NULL DEFAULT 'ISSUED',
  `due_date` TEXT NOT NULL,
  `paid_at` TEXT DEFAULT NULL,
  `payment_id` TEXT DEFAULT NULL,
  `created_at` TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE,
  FOREIGN KEY (`client_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS `idx_inv_client` ON `invoices` (`client_id`);
CREATE INDEX IF NOT EXISTS `idx_inv_project` ON `invoices` (`project_id`);


