-- Video Editing Agency Management System
-- MySQL 8.0+ Relational DDL Specification
-- Character Set: utf8mb4, Collation: utf8mb4_unicode_ci

CREATE DATABASE IF NOT EXISTS `video_agency` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `video_agency`;

-- Table 1: users
CREATE TABLE IF NOT EXISTS `users` (
  `id` VARCHAR(36) NOT NULL,
  `email` VARCHAR(255) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `role` ENUM('ADMIN', 'EDITOR', 'CLIENT') NOT NULL,
  `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_users_role` (`role`),
  INDEX `idx_users_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 2: client_profiles
CREATE TABLE IF NOT EXISTS `client_profiles` (
  `id` VARCHAR(36) NOT NULL,
  `user_id` VARCHAR(36) NOT NULL UNIQUE,
  `phone` VARCHAR(50) DEFAULT NULL,
  `company_name` VARCHAR(255) DEFAULT NULL,
  `notes` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_client_profiles_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 3: editor_profiles
CREATE TABLE IF NOT EXISTS `editor_profiles` (
  `id` VARCHAR(36) NOT NULL,
  `user_id` VARCHAR(36) NOT NULL UNIQUE,
  `phone` VARCHAR(50) DEFAULT NULL,
  `skills` TEXT DEFAULT NULL,
  `experience` VARCHAR(100) DEFAULT NULL,
  `portfolio_link` VARCHAR(500) DEFAULT NULL,
  `payment_rate` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `internal_notes` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_editor_profiles_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 4: projects
CREATE TABLE IF NOT EXISTS `projects` (
  `id` VARCHAR(36) NOT NULL,
  `project_code` VARCHAR(50) NOT NULL UNIQUE,
  `title` VARCHAR(255) NOT NULL,
  `description` TEXT DEFAULT NULL,
  `video_type` VARCHAR(100) NOT NULL,
  `editing_requirements` TEXT DEFAULT NULL,
  `reference_link` VARCHAR(1000) DEFAULT NULL,
  `spec_doc_url` VARCHAR(1000) DEFAULT NULL,
  `currency` VARCHAR(10) NOT NULL DEFAULT 'USD',
  `client_budget` DECIMAL(12,2) DEFAULT NULL,
  `client_price` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `admin_quote_note` TEXT DEFAULT NULL,
  `client_id` VARCHAR(36) NOT NULL,
  `editor_id` VARCHAR(36) DEFAULT NULL,
  `editor_payment` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `status` VARCHAR(50) NOT NULL DEFAULT 'Pending Approval',
  `deadline` DATETIME DEFAULT NULL,
  `start_date` DATETIME DEFAULT NULL,
  `final_delivery_link` VARCHAR(1000) DEFAULT NULL,
  `client_approved_at` DATETIME DEFAULT NULL,
  `client_revision_notes` TEXT DEFAULT NULL,
  `advance_payment_status` VARCHAR(50) NOT NULL DEFAULT 'NONE',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_projects_status` (`status`),
  INDEX `idx_projects_client_id` (`client_id`),
  INDEX `idx_projects_editor_id` (`editor_id`),
  CONSTRAINT `fk_projects_client` FOREIGN KEY (`client_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_projects_editor` FOREIGN KEY (`editor_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 5: project_submissions
CREATE TABLE IF NOT EXISTS `project_submissions` (
  `id` VARCHAR(36) NOT NULL,
  `project_id` VARCHAR(36) NOT NULL,
  `editor_id` VARCHAR(36) NOT NULL,
  `submission_link` VARCHAR(1000) NOT NULL,
  `notes` TEXT DEFAULT NULL,
  `version` INT NOT NULL DEFAULT 1,
  `status` VARCHAR(50) NOT NULL DEFAULT 'PENDING_REVIEW',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_submissions_project` (`project_id`),
  INDEX `idx_submissions_editor` (`editor_id`),
  CONSTRAINT `fk_submissions_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_submissions_editor` FOREIGN KEY (`editor_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 6: payments
CREATE TABLE IF NOT EXISTS `payments` (
  `id` VARCHAR(36) NOT NULL,
  `project_id` VARCHAR(36) NOT NULL,
  `type` VARCHAR(50) NOT NULL,
  `amount` DECIMAL(12,2) NOT NULL,
  `currency` VARCHAR(10) NOT NULL DEFAULT 'USD',
  `payment_method` VARCHAR(100) NOT NULL,
  `payment_date` DATETIME NOT NULL,
  `reference_id` VARCHAR(255) DEFAULT NULL,
  `notes` TEXT DEFAULT NULL,
  `status` VARCHAR(50) NOT NULL DEFAULT 'VERIFIED',
  `payer_user_id` VARCHAR(36) DEFAULT NULL,
  `receipt_url` VARCHAR(1000) DEFAULT NULL,
  `deduction_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `deduction_reason` TEXT DEFAULT NULL,
  `verified_at` DATETIME DEFAULT NULL,
  `verified_by` VARCHAR(36) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_payments_project` (`project_id`),
  INDEX `idx_payments_type` (`type`),
  INDEX `idx_payments_status` (`status`),
  CONSTRAINT `fk_payments_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 7: notifications
CREATE TABLE IF NOT EXISTS `notifications` (
  `id` VARCHAR(36) NOT NULL,
  `user_id` VARCHAR(36) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `message` TEXT NOT NULL,
  `link` VARCHAR(255) DEFAULT NULL,
  `is_read` TINYINT(1) NOT NULL DEFAULT 0,
  `type` VARCHAR(50) NOT NULL DEFAULT 'INFO',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_notifications_user` (`user_id`),
  INDEX `idx_notifications_read` (`is_read`),
  CONSTRAINT `fk_notifications_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 8: direct_messages
CREATE TABLE IF NOT EXISTS `direct_messages` (
  `id` VARCHAR(36) NOT NULL,
  `sender_id` VARCHAR(36) NOT NULL,
  `receiver_id` VARCHAR(36) NOT NULL,
  `project_id` VARCHAR(36) DEFAULT NULL,
  `message` TEXT NOT NULL,
  `is_read` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_dm_sender` (`sender_id`),
  INDEX `idx_dm_receiver` (`receiver_id`),
  INDEX `idx_dm_project` (`project_id`),
  CONSTRAINT `fk_dm_sender` FOREIGN KEY (`sender_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_dm_receiver` FOREIGN KEY (`receiver_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_dm_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 9: audit_logs
CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` VARCHAR(36) NOT NULL,
  `user_id` VARCHAR(36) DEFAULT NULL,
  `action` VARCHAR(100) NOT NULL,
  `resource_type` VARCHAR(100) NOT NULL,
  `resource_id` VARCHAR(100) DEFAULT NULL,
  `details` TEXT DEFAULT NULL,
  `ip_address` VARCHAR(100) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_audit_user` (`user_id`),
  INDEX `idx_audit_action` (`action`),
  CONSTRAINT `fk_audit_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 10: portfolio_items (CineFlow Creative Showcase)
CREATE TABLE IF NOT EXISTS `portfolio_items` (
  `id` VARCHAR(64) NOT NULL,
  `editor_id` VARCHAR(64) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `description` TEXT NULL,
  `category` VARCHAR(64) NOT NULL,
  `editing_style` VARCHAR(64) NOT NULL,
  `video_url` TEXT NOT NULL,
  `video_storage_path` VARCHAR(512) NULL,
  `thumbnail_url` TEXT NULL,
  `tags` VARCHAR(512) NULL,
  `software_used` VARCHAR(255) NULL,
  `approval_status` VARCHAR(32) NOT NULL DEFAULT 'Pending Review',
  `admin_review_notes` TEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_portfolio_editor` (`editor_id`),
  INDEX `idx_portfolio_status` (`approval_status`),
  INDEX `idx_portfolio_category` (`category`),
  INDEX `idx_portfolio_style` (`editing_style`),
  CONSTRAINT `fk_portfolio_editor` FOREIGN KEY (`editor_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 11: showcase_requests
CREATE TABLE IF NOT EXISTS `showcase_requests` (
  `id` VARCHAR(64) NOT NULL,
  `client_id` VARCHAR(64) NOT NULL,
  `portfolio_item_id` VARCHAR(64) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `description` TEXT NOT NULL,
  `deadline` VARCHAR(64) NULL,
  `additional_instructions` TEXT NULL,
  `reference_link` TEXT NULL,
  `status` VARCHAR(64) NOT NULL DEFAULT 'Pending Admin Review',
  `converted_project_id` VARCHAR(64) NULL,
  `admin_notes` TEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_showcase_client` (`client_id`),
  INDEX `idx_showcase_portfolio` (`portfolio_item_id`),
  INDEX `idx_showcase_status` (`status`),
  CONSTRAINT `fk_showcase_client` FOREIGN KEY (`client_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_showcase_portfolio` FOREIGN KEY (`portfolio_item_id`) REFERENCES `portfolio_items` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_showcase_project` FOREIGN KEY (`converted_project_id`) REFERENCES `projects` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ========================================================
-- CineFlow Multi-Service Agency Architecture Extensions
-- ========================================================

-- Table 12: services
CREATE TABLE IF NOT EXISTS `services` (
  `id` VARCHAR(64) NOT NULL,
  `code` VARCHAR(50) NOT NULL UNIQUE,
  `name` VARCHAR(150) NOT NULL,
  `description` TEXT NULL,
  `icon` VARCHAR(50) NOT NULL DEFAULT 'folder',
  `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 13: service_packages
CREATE TABLE IF NOT EXISTS `service_packages` (
  `id` VARCHAR(64) NOT NULL,
  `service_id` VARCHAR(64) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `description` TEXT NULL,
  `base_price_usd` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `base_price_inr` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `estimated_delivery_days` INT NOT NULL DEFAULT 3,
  `is_popular` TINYINT(1) NOT NULL DEFAULT 0,
  `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_pkg_service` (`service_id`),
  CONSTRAINT `fk_pkg_service` FOREIGN KEY (`service_id`) REFERENCES `services` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 14: user_skills
CREATE TABLE IF NOT EXISTS `user_skills` (
  `id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(64) NOT NULL,
  `service_code` VARCHAR(50) NOT NULL,
  `proficiency_level` ENUM('JUNIOR', 'MID', 'SENIOR', 'LEAD') NOT NULL DEFAULT 'MID',
  `custom_rate_usd` DECIMAL(12,2) DEFAULT NULL,
  `custom_rate_inr` DECIMAL(12,2) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_service` (`user_id`, `service_code`),
  CONSTRAINT `fk_user_skills_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 15: video_project_details
CREATE TABLE IF NOT EXISTS `video_project_details` (
  `project_id` VARCHAR(64) NOT NULL,
  `aspect_ratio` VARCHAR(20) NOT NULL DEFAULT '16:9',
  `target_duration` VARCHAR(50) NULL,
  `raw_footage_url` VARCHAR(1000) NULL,
  `audio_specs` VARCHAR(255) DEFAULT '-14 LUFS standard broadcast',
  `captions_required` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`project_id`),
  CONSTRAINT `fk_vpd_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 16: website_project_details
CREATE TABLE IF NOT EXISTS `website_project_details` (
  `project_id` VARCHAR(64) NOT NULL,
  `website_type` VARCHAR(100) NOT NULL,
  `page_count` INT NOT NULL DEFAULT 1,
  `tech_stack` VARCHAR(255) DEFAULT 'React, Node.js, Tailwind CSS',
  `figma_url` VARCHAR(1000) NULL,
  `content_provided` VARCHAR(50) NOT NULL DEFAULT 'CLIENT_PROVIDED',
  `domain_name` VARCHAR(255) NULL,
  `domain_status` VARCHAR(50) NOT NULL DEFAULT 'ALREADY_OWNED',
  `hosting_provider` VARCHAR(100) DEFAULT 'Vercel / Cloudflare',
  `repository_url` VARCHAR(1000) NULL,
  `staging_url` VARCHAR(1000) NULL,
  `production_url` VARCHAR(1000) NULL,
  PRIMARY KEY (`project_id`),
  CONSTRAINT `fk_wpd_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 17: thumbnail_project_details
CREATE TABLE IF NOT EXISTS `thumbnail_project_details` (
  `project_id` VARCHAR(64) NOT NULL,
  `thumbnail_type` VARCHAR(100) NOT NULL,
  `quantity` INT NOT NULL DEFAULT 1,
  `title_hook_text` VARCHAR(255) NOT NULL,
  `brand_guidelines_url` VARCHAR(1000) NULL,
  `source_assets_url` VARCHAR(1000) NULL,
  `target_dimensions` VARCHAR(50) NOT NULL DEFAULT '1280x720',
  `ab_testing_variations` TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`project_id`),
  CONSTRAINT `fk_tpd_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 18: social_media_contracts
CREATE TABLE IF NOT EXISTS `social_media_contracts` (
  `id` VARCHAR(64) NOT NULL,
  `project_id` VARCHAR(64) NOT NULL,
  `client_id` VARCHAR(64) NOT NULL,
  `billing_interval` VARCHAR(30) NOT NULL DEFAULT 'MONTHLY',
  `monthly_fee` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `currency` VARCHAR(10) NOT NULL DEFAULT 'USD',
  `start_date` DATE NOT NULL,
  `next_billing_date` DATE NOT NULL,
  `contract_status` ENUM('ACTIVE', 'PAUSED', 'EXPIRED', 'CANCELLED') NOT NULL DEFAULT 'ACTIVE',
  `quota_static_posts` INT NOT NULL DEFAULT 12,
  `quota_video_reels` INT NOT NULL DEFAULT 4,
  `quota_stories` INT NOT NULL DEFAULT 8,
  `target_platforms` VARCHAR(255) NOT NULL DEFAULT 'Instagram, LinkedIn, YouTube',
  `brand_voice_notes` TEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_smc_client` (`client_id`),
  INDEX `idx_smc_project` (`project_id`),
  CONSTRAINT `fk_smc_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_smc_client` FOREIGN KEY (`client_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 19: content_calendars
CREATE TABLE IF NOT EXISTS `content_calendars` (
  `id` VARCHAR(64) NOT NULL,
  `contract_id` VARCHAR(64) NOT NULL,
  `month` INT NOT NULL,
  `year` INT NOT NULL,
  `status` ENUM('PLANNING', 'IN_PRODUCTION', 'CLIENT_REVIEW', 'APPROVED', 'COMPLETED') NOT NULL DEFAULT 'PLANNING',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_contract_period` (`contract_id`, `month`, `year`),
  CONSTRAINT `fk_cc_contract` FOREIGN KEY (`contract_id`) REFERENCES `social_media_contracts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 20: content_items
CREATE TABLE IF NOT EXISTS `content_items` (
  `id` VARCHAR(64) NOT NULL,
  `calendar_id` VARCHAR(64) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `platform` VARCHAR(50) NOT NULL,
  `post_type` VARCHAR(50) NOT NULL,
  `caption` TEXT NULL,
  `hashtags` TEXT NULL,
  `media_asset_url` VARCHAR(1000) NULL,
  `scheduled_date` DATETIME NOT NULL,
  `status` VARCHAR(50) NOT NULL DEFAULT 'DRAFT',
  `client_feedback` TEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_ci_calendar` (`calendar_id`),
  INDEX `idx_ci_status` (`status`),
  CONSTRAINT `fk_ci_calendar` FOREIGN KEY (`calendar_id`) REFERENCES `content_calendars` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 21: project_deliverables
CREATE TABLE IF NOT EXISTS `project_deliverables` (
  `id` VARCHAR(64) NOT NULL,
  `project_id` VARCHAR(64) NOT NULL,
  `author_user_id` VARCHAR(64) NOT NULL,
  `version_number` INT NOT NULL DEFAULT 1,
  `deliverable_type` VARCHAR(50) NOT NULL,
  `primary_url` VARCHAR(1000) NOT NULL,
  `preview_thumbnail_url` VARCHAR(1000) NULL,
  `notes` TEXT NULL,
  `approval_status` VARCHAR(50) NOT NULL DEFAULT 'PENDING_ADMIN',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_pd_project` (`project_id`),
  CONSTRAINT `fk_pd_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_pd_user` FOREIGN KEY (`author_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 22: invoices
CREATE TABLE IF NOT EXISTS `invoices` (
  `id` VARCHAR(64) NOT NULL,
  `invoice_number` VARCHAR(50) NOT NULL UNIQUE,
  `project_id` VARCHAR(64) NOT NULL,
  `client_id` VARCHAR(64) NOT NULL,
  `amount` DECIMAL(12,2) NOT NULL,
  `currency` VARCHAR(10) NOT NULL DEFAULT 'USD',
  `status` VARCHAR(30) NOT NULL DEFAULT 'ISSUED',
  `due_date` DATE NOT NULL,
  `paid_at` DATETIME NULL,
  `payment_id` VARCHAR(64) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_inv_client` (`client_id`),
  INDEX `idx_inv_project` (`project_id`),
  CONSTRAINT `fk_inv_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_inv_client` FOREIGN KEY (`client_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


