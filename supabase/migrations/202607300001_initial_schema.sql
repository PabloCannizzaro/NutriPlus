CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(160) PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  email VARCHAR(254) NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'disabled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_users_email UNIQUE (email)
);

CREATE TABLE IF NOT EXISTS user_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  birth_date DATE,
  biological_sex VARCHAR(16) NOT NULL DEFAULT 'unspecified'
    CHECK (biological_sex IN ('female', 'male', 'unspecified')),
  height_cm NUMERIC(5,2),
  current_weight_kg NUMERIC(6,2),
  target_weight_kg NUMERIC(6,2),
  activity_level VARCHAR(16) NOT NULL DEFAULT 'moderate'
    CHECK (activity_level IN ('sedentary', 'light', 'moderate', 'high', 'very_high')),
  timezone VARCHAR(64) NOT NULL DEFAULT 'America/Argentina/Buenos_Aires',
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_profile_height CHECK (height_cm IS NULL OR height_cm BETWEEN 80 AND 260),
  CONSTRAINT chk_profile_weight CHECK (current_weight_kg IS NULL OR current_weight_kg BETWEEN 25 AND 500),
  CONSTRAINT chk_profile_target_weight CHECK (target_weight_kg IS NULL OR target_weight_kg BETWEEN 25 AND 500)
);

CREATE TABLE IF NOT EXISTS exercise_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  exercises BOOLEAN NOT NULL DEFAULT FALSE,
  primary_exercise VARCHAR(120),
  strength_training BOOLEAN NOT NULL DEFAULT FALSE,
  days_per_week SMALLINT NOT NULL DEFAULT 0 CHECK (days_per_week BETWEEN 0 AND 7),
  session_minutes SMALLINT NOT NULL DEFAULT 0 CHECK (session_minutes BETWEEN 0 AND 600),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_goals (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  goal_type VARCHAR(24) NOT NULL DEFAULT 'maintain_weight'
    CHECK (goal_type IN ('definition', 'maintain_weight', 'gradual_loss')),
  calories INTEGER NOT NULL DEFAULT 2000 CHECK (calories BETWEEN 1000 AND 10000),
  protein_grams NUMERIC(6,2) NOT NULL DEFAULT 120 CHECK (protein_grams >= 0),
  carbohydrate_grams NUMERIC(6,2) NOT NULL DEFAULT 230 CHECK (carbohydrate_grams >= 0),
  fat_grams NUMERIC(6,2) NOT NULL DEFAULT 67 CHECK (fat_grams >= 0),
  is_manual BOOLEAN NOT NULL DEFAULT FALSE,
  effective_from DATE NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS goal_history (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  goal_type VARCHAR(24) NOT NULL
    CHECK (goal_type IN ('definition', 'maintain_weight', 'gradual_loss')),
  calories INTEGER NOT NULL CHECK (calories >= 0),
  protein_grams NUMERIC(6,2) NOT NULL CHECK (protein_grams >= 0),
  carbohydrate_grams NUMERIC(6,2) NOT NULL CHECK (carbohydrate_grams >= 0),
  fat_grams NUMERIC(6,2) NOT NULL CHECK (fat_grams >= 0),
  estimated_deficit_calories INTEGER NOT NULL DEFAULT 0,
  estimated_weekly_change_kg NUMERIC(5,3) NOT NULL DEFAULT 0,
  is_manual BOOLEAN NOT NULL DEFAULT FALSE,
  effective_from DATE NOT NULL,
  effective_to DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_goal_history_dates CHECK (effective_to IS NULL OR effective_to >= effective_from)
);
CREATE INDEX IF NOT EXISTS idx_goal_history_user_date
  ON goal_history (user_id, effective_from);

CREATE TABLE IF NOT EXISTS daily_targets (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_date DATE NOT NULL,
  goal_type VARCHAR(24) NOT NULL
    CHECK (goal_type IN ('definition', 'maintain_weight', 'gradual_loss')),
  calories INTEGER NOT NULL CHECK (calories >= 0),
  protein_grams NUMERIC(6,2) NOT NULL CHECK (protein_grams >= 0),
  carbohydrate_grams NUMERIC(6,2) NOT NULL CHECK (carbohydrate_grams >= 0),
  fat_grams NUMERIC(6,2) NOT NULL CHECK (fat_grams >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_daily_targets_user_date UNIQUE (user_id, target_date)
);
CREATE INDEX IF NOT EXISTS idx_daily_targets_date ON daily_targets (target_date);

CREATE TABLE IF NOT EXISTS user_sessions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_jti UUID NOT NULL,
  refresh_token_hash CHAR(64) NOT NULL,
  device_name VARCHAR(160),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_sessions_jti UNIQUE (refresh_jti)
);
CREATE INDEX IF NOT EXISTS idx_sessions_user_active
  ON user_sessions (user_id, revoked_at, expires_at);

CREATE TABLE IF NOT EXISTS biometric_preferences (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS weight_records (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  weight_kg NUMERIC(6,2) NOT NULL CHECK (weight_kg BETWEEN 25 AND 500),
  recorded_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_weight_user_date ON weight_records (user_id, recorded_at);

CREATE TABLE IF NOT EXISTS meal_drafts (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  meal_name VARCHAR(180) NOT NULL,
  context_text VARCHAR(2000),
  meal_type VARCHAR(16) NOT NULL DEFAULT 'other'
    CHECK (meal_type IN ('breakfast', 'lunch', 'snack', 'dinner', 'other')),
  image_path VARCHAR(500),
  needs_clarification BOOLEAN NOT NULL DEFAULT FALSE,
  questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  warnings JSONB NOT NULL DEFAULT '[]'::jsonb,
  analyzed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_drafts_user_expiry ON meal_drafts (user_id, expires_at);

CREATE TABLE IF NOT EXISTS meal_draft_items (
  id UUID PRIMARY KEY,
  draft_id UUID NOT NULL REFERENCES meal_drafts(id) ON DELETE CASCADE,
  name VARCHAR(180) NOT NULL,
  estimated_grams NUMERIC(8,2) NOT NULL,
  calories NUMERIC(9,2) NOT NULL,
  protein_grams NUMERIC(8,2) NOT NULL,
  carbohydrate_grams NUMERIC(8,2) NOT NULL,
  fat_grams NUMERIC(8,2) NOT NULL,
  cooking_method VARCHAR(120) NOT NULL,
  confidence NUMERIC(4,3) NOT NULL,
  sort_order SMALLINT NOT NULL CHECK (sort_order >= 0),
  CONSTRAINT chk_draft_item_numbers CHECK (
    estimated_grams >= 0 AND calories >= 0 AND protein_grams >= 0
    AND carbohydrate_grams >= 0 AND fat_grams >= 0
  ),
  CONSTRAINT chk_draft_confidence CHECK (confidence BETWEEN 0 AND 1)
);
CREATE INDEX IF NOT EXISTS idx_draft_items_draft
  ON meal_draft_items (draft_id, sort_order);

CREATE TABLE IF NOT EXISTS meals (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  meal_name VARCHAR(180) NOT NULL,
  meal_type VARCHAR(16) NOT NULL DEFAULT 'other'
    CHECK (meal_type IN ('breakfast', 'lunch', 'snack', 'dinner', 'other')),
  consumed_at TIMESTAMPTZ NOT NULL,
  total_calories NUMERIC(9,2) NOT NULL,
  total_protein_grams NUMERIC(8,2) NOT NULL,
  total_carbohydrate_grams NUMERIC(8,2) NOT NULL,
  total_fat_grams NUMERIC(8,2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_meal_totals CHECK (
    total_calories >= 0 AND total_protein_grams >= 0
    AND total_carbohydrate_grams >= 0 AND total_fat_grams >= 0
  )
);
CREATE INDEX IF NOT EXISTS idx_meals_user_date ON meals (user_id, consumed_at);
CREATE INDEX IF NOT EXISTS idx_meals_user_type ON meals (user_id, meal_type);

CREATE TABLE IF NOT EXISTS meal_items (
  id UUID PRIMARY KEY,
  meal_id UUID NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
  name VARCHAR(180) NOT NULL,
  grams NUMERIC(8,2) NOT NULL,
  calories NUMERIC(9,2) NOT NULL,
  protein_grams NUMERIC(8,2) NOT NULL,
  carbohydrate_grams NUMERIC(8,2) NOT NULL,
  fat_grams NUMERIC(8,2) NOT NULL,
  cooking_method VARCHAR(120) NOT NULL,
  sort_order SMALLINT NOT NULL CHECK (sort_order >= 0),
  CONSTRAINT chk_meal_item_numbers CHECK (
    grams >= 0 AND calories >= 0 AND protein_grams >= 0
    AND carbohydrate_grams >= 0 AND fat_grams >= 0
  )
);
CREATE INDEX IF NOT EXISTS idx_meal_items_meal ON meal_items (meal_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_meal_items_name ON meal_items (name);

CREATE TABLE IF NOT EXISTS consultation_threads (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(180) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_threads_user_updated
  ON consultation_threads (user_id, updated_at);

CREATE TABLE IF NOT EXISTS consultation_messages (
  id UUID PRIMARY KEY,
  thread_id UUID NOT NULL REFERENCES consultation_threads(id) ON DELETE CASCADE,
  role VARCHAR(16) NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  had_image BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_messages_thread_date
  ON consultation_messages (thread_id, created_at);

CREATE TABLE IF NOT EXISTS daily_summaries (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  summary_date DATE NOT NULL,
  calories NUMERIC(9,2) NOT NULL DEFAULT 0,
  protein_grams NUMERIC(8,2) NOT NULL DEFAULT 0,
  carbohydrate_grams NUMERIC(8,2) NOT NULL DEFAULT 0,
  fat_grams NUMERIC(8,2) NOT NULL DEFAULT 0,
  meal_count SMALLINT NOT NULL DEFAULT 0 CHECK (meal_count >= 0),
  status VARCHAR(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'completed', 'incomplete', 'no_records')),
  evaluated_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_summaries_user_date UNIQUE (user_id, summary_date)
);
CREATE INDEX IF NOT EXISTS idx_summaries_user_status
  ON daily_summaries (user_id, status, summary_date);

CREATE TABLE IF NOT EXISTS streaks (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  current_streak INTEGER NOT NULL DEFAULT 0 CHECK (current_streak >= 0),
  best_streak INTEGER NOT NULL DEFAULT 0 CHECK (best_streak >= 0),
  last_completed_date DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_profiles_updated_at ON user_profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON user_profiles
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_exercise_updated_at ON exercise_profiles;
CREATE TRIGGER trg_exercise_updated_at BEFORE UPDATE ON exercise_profiles
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_goals_updated_at ON user_goals;
CREATE TRIGGER trg_goals_updated_at BEFORE UPDATE ON user_goals
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_biometric_updated_at ON biometric_preferences;
CREATE TRIGGER trg_biometric_updated_at BEFORE UPDATE ON biometric_preferences
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_meals_updated_at ON meals;
CREATE TRIGGER trg_meals_updated_at BEFORE UPDATE ON meals
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_threads_updated_at ON consultation_threads;
CREATE TRIGGER trg_threads_updated_at BEFORE UPDATE ON consultation_threads
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_summaries_updated_at ON daily_summaries;
CREATE TRIGGER trg_summaries_updated_at BEFORE UPDATE ON daily_summaries
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS trg_streaks_updated_at ON streaks;
CREATE TRIGGER trg_streaks_updated_at BEFORE UPDATE ON streaks
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
