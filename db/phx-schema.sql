-- PHX-003 canonical empty-DB schema (DDL only; no seed rows; no DB-name qualifiers).
-- Charset/collation/engine applied per table. Idempotent via IF NOT EXISTS.
-- Derived from migrate-* DDL union + runtime column usage.
SET NAMES utf8mb4;

-- ── products ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  price DECIMAL(10,2) NOT NULL,
  category VARCHAR(100),
  badge VARCHAR(50),
  image VARCHAR(500),
  stock VARCHAR(50) DEFAULT 'Digital',
  active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  short_description TEXT,
  full_description TEXT,
  seo_title VARCHAR(60),
  meta_description VARCHAR(160),
  focus_keyword VARCHAR(100),
  features TEXT,
  og_image VARCHAR(500),
  slug VARCHAR(255),
  product_version INT UNSIGNED NOT NULL DEFAULT 0,
  lifecycle_mode ENUM('permanent','seasonal') NOT NULL DEFAULT 'permanent',
  shop_listed TINYINT(1) NOT NULL DEFAULT 1,
  season_name VARCHAR(120) NULL,
  season_starts_at DATETIME NULL COMMENT 'UTC instant inclusive',
  season_ends_at DATETIME NULL COMMENT 'UTC instant exclusive',
  season_paused TINYINT(1) NOT NULL DEFAULT 0,
  season_show_countdown TINYINT(1) NOT NULL DEFAULT 1,
  season_ended_notice TEXT NULL,
  available_offers_heading VARCHAR(120) NULL,
  season_available_ids JSON NULL,
  season_upcoming_ids JSON NULL,
  updated_at TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP, -- PHX-INFERRED
  UNIQUE KEY unique_slug (slug),
  KEY idx_products_sales_cards (active, shop_listed, lifecycle_mode, season_paused, season_starts_at, season_ends_at),
  KEY idx_products_hub_season (lifecycle_mode, active, season_starts_at, season_ends_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── orders ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id VARCHAR(20) UNIQUE NOT NULL,
  customer_name VARCHAR(255) NOT NULL,
  customer_email VARCHAR(255) NOT NULL,
  customer_phone VARCHAR(50) NOT NULL,
  delivery_address TEXT,
  city VARCHAR(100),
  postcode VARCHAR(20),
  notes TEXT,
  payment_method ENUM('bank_transfer','cod') DEFAULT 'bank_transfer',
  receipt_path VARCHAR(500),
  status ENUM('pending','confirmed','dispatched','delivered','cancelled') DEFAULT 'pending',
  cancel_reason VARCHAR(50) NULL DEFAULT NULL,
  total DECIMAL(10,2) NOT NULL,
  coupon_code VARCHAR(50),
  discount_amount DECIMAL(10,2) DEFAULT 0,
  vat_amount DECIMAL(10,2) DEFAULT 0,
  payment_reference VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── order_items ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id VARCHAR(20) NOT NULL,
  product_id INT NOT NULL,
  product_name VARCHAR(255) NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  quantity INT DEFAULT 1,
  KEY idx_order_items_order (order_id), -- PHX-INFERRED
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── order_idempotency_keys ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS order_idempotency_keys (
  idempotency_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'client UUID v4 lowercase',
  request_hash    CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'sha256 of canonical order request; no raw PII',
  order_id        VARCHAR(20) NOT NULL,
  created_at      DATETIME(3) NOT NULL,
  PRIMARY KEY (idempotency_key),
  UNIQUE KEY uq_oik_order_id (order_id),
  KEY idx_oik_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── site_content ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS site_content (
  id INT AUTO_INCREMENT PRIMARY KEY,
  content_key VARCHAR(100) UNIQUE NOT NULL,
  content_value TEXT,
  content_type ENUM('text','textarea','image','url','json') DEFAULT 'text',
  page_name VARCHAR(50),
  label VARCHAR(100),
  section_order INT DEFAULT 0,
  is_visible TINYINT(1) DEFAULT 1,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── admin_sessions ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS admin_sessions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  token_hash VARCHAR(64) NOT NULL,
  staff_id INT NULL,
  principal_type ENUM('master','staff') NOT NULL,
  principal_name VARCHAR(255) NOT NULL,
  role ENUM('super_admin','manager','writer') NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_seen_at DATETIME NULL,
  ip_address VARCHAR(64) NULL,
  user_agent VARCHAR(512) NULL,
  UNIQUE KEY uniq_admin_session_token (token_hash),
  KEY idx_admin_session_expires (expires_at),
  KEY idx_admin_session_staff (staff_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── admin_staff ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS admin_staff (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('super_admin','manager','writer') DEFAULT 'writer',
  active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_login_at DATETIME NULL,
  password_changed_at DATETIME NULL,
  updated_at DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── admin_audit_log ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS admin_audit_log (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  actor_type ENUM('master','staff') NOT NULL,
  actor_staff_id INT NULL,
  actor_name VARCHAR(255) NOT NULL,
  actor_role ENUM('super_admin','manager','writer') NOT NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(100) NOT NULL,
  entity_id VARCHAR(191) NULL,
  summary VARCHAR(500) NULL,
  metadata_json TEXT NULL,
  ip_address VARCHAR(64) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_audit_created (created_at),
  KEY idx_audit_actor_staff (actor_staff_id),
  KEY idx_audit_action (action),
  KEY idx_audit_entity_type (entity_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── blog_posts ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS blog_posts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(500) NOT NULL,
  slug VARCHAR(500),
  excerpt TEXT,
  content LONGTEXT,
  category VARCHAR(100) DEFAULT 'Guides',
  emoji VARCHAR(10) DEFAULT '📝',
  badge VARCHAR(50) DEFAULT 'guide',
  badgeText VARCHAR(50) DEFAULT 'Guide',
  featured_image VARCHAR(1000),
  meta_title VARCHAR(500),
  meta_description VARCHAR(500),
  focus_keyword VARCHAR(255),
  status VARCHAR(20) DEFAULT 'published',
  featured TINYINT(1) DEFAULT 0,
  active TINYINT(1) DEFAULT 1,
  canonical_url VARCHAR(500),
  faqs TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP, -- PHX-INFERRED
  KEY idx_blog_posts_slug (slug) -- PHX-INFERRED
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── faqs ───────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS faqs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  category VARCHAR(100) DEFAULT 'General',
  sort_order INT DEFAULT 0,
  is_visible TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── coupons ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS coupons (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(50) UNIQUE NOT NULL,
  type ENUM('percentage','fixed') NOT NULL,
  value DECIMAL(10,2) NOT NULL,
  minimum_order DECIMAL(10,2) DEFAULT 0,
  usage_limit INT DEFAULT NULL,
  used_count INT DEFAULT 0,
  expires_at DATE DEFAULT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── contact_messages ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS contact_messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255),
  email VARCHAR(255),
  phone VARCHAR(50),
  subject VARCHAR(255),
  message TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── chat_leads ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS chat_leads (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_name VARCHAR(255),
  customer_whatsapp VARCHAR(50),
  customer_email VARCHAR(255),
  interested_in VARCHAR(255),
  chat_history TEXT,
  handled TINYINT(1) NOT NULL DEFAULT 0,
  handled_at DATETIME NULL,
  ip_address VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── berlin_training (legacy table retained by migrate-core DDL) ────────────
CREATE TABLE IF NOT EXISTS berlin_training (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  content TEXT NOT NULL,
  is_active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── berlin_training_chat_messages ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS berlin_training_chat_messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  role ENUM('user','assistant') NOT NULL,
  content TEXT NOT NULL,
  saved_training_title VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── customer_reviews ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS customer_reviews (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  status         ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  display_name   VARCHAR(80)  NOT NULL,
  rating         TINYINT UNSIGNED NOT NULL,
  review_text    TEXT NOT NULL,
  original_text  TEXT NULL COMMENT 'set on first admin edit; never shown publicly',
  product_id     INT NULL,
  order_id       VARCHAR(20) NULL,
  is_verified    TINYINT(1) NOT NULL DEFAULT 0,
  text_hash      CHAR(64) NOT NULL COMMENT 'sha256 of normalised text for duplicate guard',
  consent_at     DATETIME(3) NOT NULL,
  created_at     DATETIME(3) NOT NULL,
  moderated_at   DATETIME(3) NULL,
  moderated_by   VARCHAR(100) NULL,
  edited_at      DATETIME(3) NULL,
  edit_note      VARCHAR(255) NULL,
  PRIMARY KEY (id),
  KEY idx_status_created (status, created_at),
  KEY idx_product_status (product_id, status),
  KEY idx_text_hash (text_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── content_drafts ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS content_drafts (
  id                  BIGINT NOT NULL AUTO_INCREMENT,
  entity_type         VARCHAR(30) CHARACTER SET ascii COLLATE ascii_bin NOT NULL COMMENT 'phase 1: site_content_page',
  entity_id           VARCHAR(191) NOT NULL COMMENT 'page_name for site_content_page',
  draft_json          LONGTEXT NOT NULL COMMENT 'changed keys only: {key:{value,base_hash}}; no secrets',
  draft_version       INT NOT NULL DEFAULT 1,
  created_by_name     VARCHAR(255) NOT NULL,
  created_by_staff_id INT NULL,
  updated_by_name     VARCHAR(255) NOT NULL,
  updated_by_staff_id INT NULL,
  created_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cd_entity (entity_type, entity_id),
  KEY idx_cd_updated (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── content_revisions ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS content_revisions (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  entity_type VARCHAR(50) NOT NULL,
  entity_id VARCHAR(191) NOT NULL,
  entity_label VARCHAR(255) NULL,
  revision_action VARCHAR(30) NOT NULL,
  snapshot_json LONGTEXT NOT NULL,
  changed_fields_json TEXT NULL,
  actor_type ENUM('master','staff') NOT NULL,
  actor_staff_id INT NULL,
  actor_name VARCHAR(255) NOT NULL,
  actor_role ENUM('super_admin','manager','writer') NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_cr_entity_created (entity_type, entity_id, created_at),
  INDEX idx_cr_created (created_at),
  INDEX idx_cr_actor_staff (actor_staff_id),
  INDEX idx_cr_action (revision_action)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── media_assets ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS media_assets (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  url VARCHAR(1000) NOT NULL,
  url_hash CHAR(64) NOT NULL,
  public_id VARCHAR(500) NULL,
  provider VARCHAR(30) NOT NULL,
  purpose VARCHAR(50) NOT NULL,
  original_name VARCHAR(255) NULL,
  mime_type VARCHAR(100) NULL,
  format VARCHAR(50) NULL,
  bytes BIGINT NULL,
  width INT NULL,
  height INT NULL,
  resource_type VARCHAR(50) NULL,
  source VARCHAR(30) NOT NULL DEFAULT 'upload',
  uploaded_by_type VARCHAR(20) NULL,
  uploaded_by_staff_id INT NULL,
  uploaded_by_name VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_media_url_purpose (url_hash, purpose),
  KEY idx_media_created (created_at),
  KEY idx_media_purpose (purpose),
  KEY idx_media_provider (provider),
  KEY idx_media_uploader (uploaded_by_staff_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── url_redirects ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS url_redirects (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  source_path VARCHAR(512) NOT NULL,
  destination_path VARCHAR(512) NOT NULL,
  redirect_type SMALLINT NOT NULL DEFAULT 308,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_url_redirects_source (source_path),
  KEY idx_url_redirects_active (active),
  KEY idx_url_redirects_updated (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── seo_diagnostic_issues ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS seo_diagnostic_issues (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  issue_key VARCHAR(191) NOT NULL,
  rule_code VARCHAR(64) NOT NULL,
  entity_type ENUM('product','blog') NOT NULL,
  entity_id VARCHAR(32) NOT NULL,
  entity_label VARCHAR(255) NULL,
  category VARCHAR(32) NOT NULL,
  severity VARCHAR(32) NOT NULL,
  field_name VARCHAR(64) NULL,
  status ENUM('open','resolved') NOT NULL DEFAULT 'open',
  resolution_reason VARCHAR(64) NULL,
  first_seen_at DATETIME NOT NULL,
  last_seen_at DATETIME NOT NULL,
  resolved_at DATETIME NULL,
  reopened_count INT UNSIGNED NOT NULL DEFAULT 0,
  occurrence_count INT UNSIGNED NOT NULL DEFAULT 1,
  latest_message VARCHAR(500) NOT NULL,
  latest_evidence VARCHAR(500) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sdi_issue_key (issue_key),
  KEY idx_sdi_entity_status (entity_type, entity_id, status),
  KEY idx_sdi_status_last_seen (status, last_seen_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── seo_decision_evidence ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS seo_decision_evidence (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  opportunity_id VARCHAR(128) NOT NULL,
  topic VARCHAR(200) NULL,
  intent VARCHAR(200) NULL,
  decision_action VARCHAR(64) NOT NULL,
  target_entity_id INT NULL,
  target_url VARCHAR(500) NULL,
  scheduler_eligible TINYINT(1) NOT NULL,
  decision_reason_codes TEXT NOT NULL,
  decision_explanation VARCHAR(280) NOT NULL,
  priority_tier TINYINT NOT NULL,
  priority_class VARCHAR(64) NOT NULL,
  uncertainty VARCHAR(16) NOT NULL,
  uncertainty_reasons TEXT NULL,
  estimated_cost VARCHAR(16) NOT NULL,
  evidence_mode VARCHAR(32) NOT NULL,
  baseline_evidence TEXT NULL,
  decided_at DATETIME(3) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_sde_opportunity_decided (opportunity_id, decided_at),
  KEY idx_sde_action_decided (decision_action, decided_at),
  KEY idx_sde_target_entity_decided (target_entity_id, decided_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── seo_decision_outcomes ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS seo_decision_outcomes (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  decision_id BIGINT NOT NULL,
  window_days SMALLINT NOT NULL,
  evidence_mode VARCHAR(32) NOT NULL,
  outcome_evidence TEXT NULL,
  observed_at DATETIME(3) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_sdo_decision_window (decision_id, window_days),
  KEY idx_sdo_observed (observed_at),
  CONSTRAINT fk_sdo_decision
    FOREIGN KEY (decision_id) REFERENCES seo_decision_evidence(id)
    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── insights_sessions ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS insights_sessions (
  id                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  session_id            CHAR(36) NOT NULL COMMENT 'UUID v4 first-party session',
  visitor_id            CHAR(36) NOT NULL COMMENT 'UUID v4 first-party visitor; rotated on expiry',
  started_at            DATETIME(3) NOT NULL,
  last_seen_at          DATETIME(3) NOT NULL,
  ended_at              DATETIME(3) NULL,
  duration_ms           INT UNSIGNED NULL,
  is_new_visitor        TINYINT(1) NOT NULL DEFAULT 1,
  is_returning          TINYINT(1) NOT NULL DEFAULT 0,
  is_bot                TINYINT(1) NOT NULL DEFAULT 0,
  bot_score             TINYINT UNSIGNED NULL COMMENT '0-100 heuristic; NULL if unchecked',
  landing_path          VARCHAR(512) NOT NULL DEFAULT '/',
  exit_path             VARCHAR(512) NULL,
  referrer_host         VARCHAR(255) NULL,
  referrer_path         VARCHAR(512) NULL,
  utm_source            VARCHAR(128) NULL,
  utm_medium            VARCHAR(128) NULL,
  utm_campaign          VARCHAR(128) NULL,
  utm_term              VARCHAR(128) NULL,
  utm_content           VARCHAR(128) NULL,
  gclid                 VARCHAR(128) NULL,
  fbclid                VARCHAR(128) NULL,
  msclkid               VARCHAR(128) NULL,
  wbraid                VARCHAR(128) NULL,
  gbraid                VARCHAR(128) NULL,
  ip_address            VARCHAR(45) NULL COMMENT 'Full or masked; super_admin UI only for full',
  ip_masked             TINYINT(1) NOT NULL DEFAULT 0,
  ip_masked_at          DATETIME(3) NULL,
  country_code          CHAR(2) NULL,
  country_name          VARCHAR(128) NULL,
  region_name           VARCHAR(128) NULL,
  city_name             VARCHAR(128) NULL,
  asn                   INT UNSIGNED NULL,
  network_provider      VARCHAR(255) NULL COMMENT 'AS org / provider label',
  geo_source            ENUM('city_lite','country_lite','asn_lite','unknown','missing_file') NOT NULL DEFAULT 'unknown',
  device_type           ENUM('desktop','mobile','tablet','other','unknown') NOT NULL DEFAULT 'unknown',
  browser_name          VARCHAR(64) NULL,
  browser_version       VARCHAR(32) NULL,
  os_name               VARCHAR(64) NULL,
  os_version            VARCHAR(32) NULL,
  language              VARCHAR(32) NULL,
  screen_w              SMALLINT UNSIGNED NULL,
  screen_h              SMALLINT UNSIGNED NULL,
  pageview_count        INT UNSIGNED NOT NULL DEFAULT 0,
  event_count           INT UNSIGNED NOT NULL DEFAULT 0,
  order_id              VARCHAR(64) NULL COMMENT 'Linked when Place Order succeeds',
  consent_analytics     TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Must be 1 to record',
  created_at            DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at            DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_insights_sessions_session_id (session_id),
  KEY idx_insights_sessions_visitor_started (visitor_id, started_at),
  KEY idx_insights_sessions_started (started_at),
  KEY idx_insights_sessions_geo (country_code, region_name(64), city_name(64), started_at),
  KEY idx_insights_sessions_source (utm_source, utm_medium, started_at),
  KEY idx_insights_sessions_gclid (gclid),
  KEY idx_insights_sessions_order (order_id),
  KEY idx_insights_sessions_ip_mask (ip_masked, started_at),
  KEY idx_insights_sessions_bot (is_bot, started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── insights_events ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS insights_events (
  id                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  session_id            CHAR(36) NOT NULL,
  visitor_id            CHAR(36) NOT NULL,
  event_time            DATETIME(3) NOT NULL,
  event_type            VARCHAR(64) NOT NULL COMMENT 'page_view|scroll_depth|click|search|error|checkout_*|...',
  path                  VARCHAR(512) NOT NULL,
  title                 VARCHAR(255) NULL COMMENT 'document.title truncated; never form field values',
  referrer_path         VARCHAR(512) NULL,
  props_json            JSON NULL,
  time_on_page_ms       INT UNSIGNED NULL,
  scroll_depth_pct      TINYINT UNSIGNED NULL COMMENT '0-100 max watermark',
  click_id              VARCHAR(64) NULL COMMENT 'Taxonomy id e.g. cart_add, mini_checkout',
  search_term           VARCHAR(128) NULL COMMENT 'site search query only; truncated/lowercased',
  http_status           SMALLINT UNSIGNED NULL COMMENT '404 etc when known',
  error_kind            VARCHAR(64) NULL COMMENT 'js_error|receipt_error_name|...',
  error_name            VARCHAR(128) NULL COMMENT 'Error name only; never stack with secrets',
  order_id              VARCHAR(64) NULL,
  created_at            DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_insights_events_session_time (session_id, event_time),
  KEY idx_insights_events_visitor_time (visitor_id, event_time),
  KEY idx_insights_events_type_time (event_type, event_time),
  KEY idx_insights_events_path_time (path(191), event_time),
  KEY idx_insights_events_click (click_id, event_time),
  KEY idx_insights_events_order (order_id),
  CONSTRAINT fk_insights_events_session
    FOREIGN KEY (session_id) REFERENCES insights_sessions (session_id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── insights_daily_summary ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS insights_daily_summary (
  summary_date          DATE NOT NULL,
  visitors              INT UNSIGNED NOT NULL DEFAULT 0,
  sessions              INT UNSIGNED NOT NULL DEFAULT 0,
  pageviews             INT UNSIGNED NOT NULL DEFAULT 0,
  new_visitors          INT UNSIGNED NOT NULL DEFAULT 0,
  returning_visitors    INT UNSIGNED NOT NULL DEFAULT 0,
  bot_sessions          INT UNSIGNED NOT NULL DEFAULT 0,
  orders_attributed     INT UNSIGNED NOT NULL DEFAULT 0,
  add_to_cart           INT UNSIGNED NOT NULL DEFAULT 0,
  checkout_starts       INT UNSIGNED NOT NULL DEFAULT 0,
  place_order_clicks    INT UNSIGNED NOT NULL DEFAULT 0,
  avg_session_ms        INT UNSIGNED NULL,
  bounce_sessions       INT UNSIGNED NOT NULL DEFAULT 0,
  updated_at            DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (summary_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── insights_geo_daily ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS insights_geo_daily (
  summary_date          DATE NOT NULL,
  country_code          CHAR(2) NOT NULL DEFAULT '',
  country_name          VARCHAR(128) NOT NULL DEFAULT '',
  region_name           VARCHAR(128) NOT NULL DEFAULT '',
  city_name             VARCHAR(128) NOT NULL DEFAULT '',
  visitors              INT UNSIGNED NOT NULL DEFAULT 0,
  sessions              INT UNSIGNED NOT NULL DEFAULT 0,
  pageviews             INT UNSIGNED NOT NULL DEFAULT 0,
  orders_attributed     INT UNSIGNED NOT NULL DEFAULT 0,
  updated_at            DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (summary_date, country_code, region_name, city_name),
  KEY idx_insights_geo_daily_country (country_code, summary_date),
  KEY idx_insights_geo_daily_city (country_code, region_name(64), city_name(64), summary_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── insights_source_daily ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS insights_source_daily (
  summary_date          DATE NOT NULL,
  source_bucket         VARCHAR(64) NOT NULL COMMENT 'direct|organic|google_ads|utm|referral|unknown',
  utm_source            VARCHAR(128) NOT NULL DEFAULT '',
  utm_medium            VARCHAR(128) NOT NULL DEFAULT '',
  utm_campaign          VARCHAR(128) NOT NULL DEFAULT '',
  visitors              INT UNSIGNED NOT NULL DEFAULT 0,
  sessions              INT UNSIGNED NOT NULL DEFAULT 0,
  orders_attributed     INT UNSIGNED NOT NULL DEFAULT 0,
  updated_at            DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (summary_date, source_bucket, utm_source, utm_medium, utm_campaign)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── insights_page_daily ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS insights_page_daily (
  summary_date          DATE NOT NULL,
  path                  VARCHAR(512) NOT NULL,
  pageviews             INT UNSIGNED NOT NULL DEFAULT 0,
  unique_sessions       INT UNSIGNED NOT NULL DEFAULT 0,
  avg_time_on_page_ms   INT UNSIGNED NULL,
  avg_scroll_depth_pct  TINYINT UNSIGNED NULL,
  exits                 INT UNSIGNED NOT NULL DEFAULT 0,
  updated_at            DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (summary_date, path(191)),
  KEY idx_insights_page_daily_path (path(191), summary_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── insights_settings ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS insights_settings (
  setting_key           VARCHAR(64) NOT NULL,
  setting_value         VARCHAR(512) NOT NULL,
  updated_at            DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  updated_by            VARCHAR(128) NULL,
  PRIMARY KEY (setting_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── insights_cleanup_lease ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS insights_cleanup_lease (
  lease_name            VARCHAR(64) NOT NULL,
  holder                VARCHAR(128) NULL,
  acquired_at           DATETIME(3) NULL,
  last_success_at       DATETIME(3) NULL,
  last_error            VARCHAR(500) NULL,
  last_deleted_events   INT UNSIGNED NOT NULL DEFAULT 0,
  last_deleted_sessions INT UNSIGNED NOT NULL DEFAULT 0,
  last_masked_ips       INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (lease_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
