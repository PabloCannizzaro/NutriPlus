CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(100) PRIMARY KEY,
  applied_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB;

CREATE TABLE users (
  id CHAR(36) PRIMARY KEY,
  email VARCHAR(254) NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  status ENUM('active', 'disabled') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT uq_users_email UNIQUE (email)
) ENGINE=InnoDB;

CREATE TABLE user_profiles (
  user_id CHAR(36) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  birth_date DATE NULL,
  biological_sex ENUM('female', 'male', 'unspecified') NOT NULL DEFAULT 'unspecified',
  height_cm DECIMAL(5,2) NULL,
  current_weight_kg DECIMAL(6,2) NULL,
  target_weight_kg DECIMAL(6,2) NULL,
  activity_level ENUM('sedentary', 'light', 'moderate', 'high', 'very_high') NOT NULL DEFAULT 'moderate',
  timezone VARCHAR(64) NOT NULL DEFAULT 'America/Argentina/Buenos_Aires',
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_profiles_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT chk_profile_height CHECK (height_cm IS NULL OR height_cm BETWEEN 80 AND 260),
  CONSTRAINT chk_profile_weight CHECK (current_weight_kg IS NULL OR current_weight_kg BETWEEN 25 AND 500),
  CONSTRAINT chk_profile_target_weight CHECK (target_weight_kg IS NULL OR target_weight_kg BETWEEN 25 AND 500)
) ENGINE=InnoDB;

CREATE TABLE exercise_profiles (
  user_id CHAR(36) PRIMARY KEY,
  exercises BOOLEAN NOT NULL DEFAULT FALSE,
  primary_exercise VARCHAR(120) NULL,
  strength_training BOOLEAN NOT NULL DEFAULT FALSE,
  days_per_week TINYINT UNSIGNED NOT NULL DEFAULT 0,
  session_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_exercise_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT chk_exercise_days CHECK (days_per_week <= 7),
  CONSTRAINT chk_exercise_minutes CHECK (session_minutes <= 600)
) ENGINE=InnoDB;

CREATE TABLE user_goals (
  user_id CHAR(36) PRIMARY KEY,
  goal_type ENUM('definition', 'maintain_weight', 'gradual_loss') NOT NULL DEFAULT 'maintain_weight',
  calories INT UNSIGNED NOT NULL DEFAULT 2000,
  protein_grams DECIMAL(6,2) NOT NULL DEFAULT 120,
  carbohydrate_grams DECIMAL(6,2) NOT NULL DEFAULT 230,
  fat_grams DECIMAL(6,2) NOT NULL DEFAULT 67,
  is_manual BOOLEAN NOT NULL DEFAULT FALSE,
  effective_from DATE NOT NULL,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_user_goals_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT chk_goal_calories CHECK (calories BETWEEN 1000 AND 10000),
  CONSTRAINT chk_goal_macros CHECK (protein_grams >= 0 AND carbohydrate_grams >= 0 AND fat_grams >= 0)
) ENGINE=InnoDB;

CREATE TABLE goal_history (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  goal_type ENUM('definition', 'maintain_weight', 'gradual_loss') NOT NULL,
  calories INT UNSIGNED NOT NULL,
  protein_grams DECIMAL(6,2) NOT NULL,
  carbohydrate_grams DECIMAL(6,2) NOT NULL,
  fat_grams DECIMAL(6,2) NOT NULL,
  estimated_deficit_calories INT NOT NULL DEFAULT 0,
  estimated_weekly_change_kg DECIMAL(5,3) NOT NULL DEFAULT 0,
  is_manual BOOLEAN NOT NULL DEFAULT FALSE,
  effective_from DATE NOT NULL,
  effective_to DATE NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_goal_history_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT chk_goal_history_dates CHECK (effective_to IS NULL OR effective_to >= effective_from),
  INDEX idx_goal_history_user_date (user_id, effective_from)
) ENGINE=InnoDB;

CREATE TABLE daily_targets (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  target_date DATE NOT NULL,
  goal_type ENUM('definition', 'maintain_weight', 'gradual_loss') NOT NULL,
  calories INT UNSIGNED NOT NULL,
  protein_grams DECIMAL(6,2) NOT NULL,
  carbohydrate_grams DECIMAL(6,2) NOT NULL,
  fat_grams DECIMAL(6,2) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_daily_targets_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT uq_daily_targets_user_date UNIQUE (user_id, target_date),
  INDEX idx_daily_targets_date (target_date)
) ENGINE=InnoDB;

CREATE TABLE user_sessions (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  refresh_jti CHAR(36) NOT NULL,
  refresh_token_hash CHAR(64) NOT NULL,
  device_name VARCHAR(160) NULL,
  expires_at TIMESTAMP(3) NOT NULL,
  revoked_at TIMESTAMP(3) NULL,
  last_used_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT uq_sessions_jti UNIQUE (refresh_jti),
  INDEX idx_sessions_user_active (user_id, revoked_at, expires_at)
) ENGINE=InnoDB;

CREATE TABLE biometric_preferences (
  user_id CHAR(36) PRIMARY KEY,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_biometric_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE weight_records (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  weight_kg DECIMAL(6,2) NOT NULL,
  recorded_at TIMESTAMP(3) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_weight_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT chk_weight_value CHECK (weight_kg BETWEEN 25 AND 500),
  INDEX idx_weight_user_date (user_id, recorded_at)
) ENGINE=InnoDB;

CREATE TABLE meal_drafts (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  meal_name VARCHAR(180) NOT NULL,
  context_text VARCHAR(2000) NULL,
  meal_type ENUM('breakfast', 'lunch', 'snack', 'dinner', 'other') NOT NULL DEFAULT 'other',
  image_path VARCHAR(500) NULL,
  needs_clarification BOOLEAN NOT NULL DEFAULT FALSE,
  questions JSON NOT NULL,
  warnings JSON NOT NULL,
  analyzed_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at TIMESTAMP(3) NOT NULL,
  CONSTRAINT fk_drafts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_drafts_user_expiry (user_id, expires_at)
) ENGINE=InnoDB;

CREATE TABLE meal_draft_items (
  id CHAR(36) PRIMARY KEY,
  draft_id CHAR(36) NOT NULL,
  name VARCHAR(180) NOT NULL,
  estimated_grams DECIMAL(8,2) NOT NULL,
  calories DECIMAL(9,2) NOT NULL,
  protein_grams DECIMAL(8,2) NOT NULL,
  carbohydrate_grams DECIMAL(8,2) NOT NULL,
  fat_grams DECIMAL(8,2) NOT NULL,
  cooking_method VARCHAR(120) NOT NULL,
  confidence DECIMAL(4,3) NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL,
  CONSTRAINT fk_draft_items_draft FOREIGN KEY (draft_id) REFERENCES meal_drafts(id) ON DELETE CASCADE,
  CONSTRAINT chk_draft_item_numbers CHECK (
    estimated_grams >= 0 AND calories >= 0 AND protein_grams >= 0
    AND carbohydrate_grams >= 0 AND fat_grams >= 0
  ),
  CONSTRAINT chk_draft_confidence CHECK (confidence BETWEEN 0 AND 1),
  INDEX idx_draft_items_draft (draft_id, sort_order)
) ENGINE=InnoDB;

CREATE TABLE meals (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  meal_name VARCHAR(180) NOT NULL,
  meal_type ENUM('breakfast', 'lunch', 'snack', 'dinner', 'other') NOT NULL DEFAULT 'other',
  consumed_at TIMESTAMP(3) NOT NULL,
  total_calories DECIMAL(9,2) NOT NULL,
  total_protein_grams DECIMAL(8,2) NOT NULL,
  total_carbohydrate_grams DECIMAL(8,2) NOT NULL,
  total_fat_grams DECIMAL(8,2) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_meals_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT chk_meal_totals CHECK (
    total_calories >= 0 AND total_protein_grams >= 0
    AND total_carbohydrate_grams >= 0 AND total_fat_grams >= 0
  ),
  INDEX idx_meals_user_date (user_id, consumed_at),
  INDEX idx_meals_user_type (user_id, meal_type)
) ENGINE=InnoDB;

CREATE TABLE meal_items (
  id CHAR(36) PRIMARY KEY,
  meal_id CHAR(36) NOT NULL,
  name VARCHAR(180) NOT NULL,
  grams DECIMAL(8,2) NOT NULL,
  calories DECIMAL(9,2) NOT NULL,
  protein_grams DECIMAL(8,2) NOT NULL,
  carbohydrate_grams DECIMAL(8,2) NOT NULL,
  fat_grams DECIMAL(8,2) NOT NULL,
  cooking_method VARCHAR(120) NOT NULL,
  sort_order SMALLINT UNSIGNED NOT NULL,
  CONSTRAINT fk_meal_items_meal FOREIGN KEY (meal_id) REFERENCES meals(id) ON DELETE CASCADE,
  CONSTRAINT chk_meal_item_numbers CHECK (
    grams >= 0 AND calories >= 0 AND protein_grams >= 0
    AND carbohydrate_grams >= 0 AND fat_grams >= 0
  ),
  INDEX idx_meal_items_meal (meal_id, sort_order),
  INDEX idx_meal_items_name (name)
) ENGINE=InnoDB;

CREATE TABLE consultation_threads (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  title VARCHAR(180) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_threads_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_threads_user_updated (user_id, updated_at)
) ENGINE=InnoDB;

CREATE TABLE consultation_messages (
  id CHAR(36) PRIMARY KEY,
  thread_id CHAR(36) NOT NULL,
  role ENUM('user', 'assistant') NOT NULL,
  content TEXT NOT NULL,
  had_image BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_messages_thread FOREIGN KEY (thread_id) REFERENCES consultation_threads(id) ON DELETE CASCADE,
  INDEX idx_messages_thread_date (thread_id, created_at)
) ENGINE=InnoDB;

CREATE TABLE daily_summaries (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  summary_date DATE NOT NULL,
  calories DECIMAL(9,2) NOT NULL DEFAULT 0,
  protein_grams DECIMAL(8,2) NOT NULL DEFAULT 0,
  carbohydrate_grams DECIMAL(8,2) NOT NULL DEFAULT 0,
  fat_grams DECIMAL(8,2) NOT NULL DEFAULT 0,
  meal_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  status ENUM('pending', 'completed', 'incomplete', 'no_records') NOT NULL DEFAULT 'pending',
  evaluated_at TIMESTAMP(3) NULL,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_summaries_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT uq_summaries_user_date UNIQUE (user_id, summary_date),
  INDEX idx_summaries_user_status (user_id, status, summary_date)
) ENGINE=InnoDB;

CREATE TABLE streaks (
  user_id CHAR(36) PRIMARY KEY,
  current_streak INT UNSIGNED NOT NULL DEFAULT 0,
  best_streak INT UNSIGNED NOT NULL DEFAULT 0,
  last_completed_date DATE NULL,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_streaks_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
