-- Migración aditiva. Sustituye únicamente restricciones de dominio, en la transacción del migrador.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['user_goals','goal_history','daily_targets','compliance_rules'] LOOP
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', t, t || '_goal_type_check');
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (goal_type IN (''definition'',''maintain_weight'',''gradual_loss'',''muscle_gain''))',t,t || '_goal_type_check');
  END LOOP;
END $$;

ALTER TABLE user_profiles ADD COLUMN preferences jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(preferences)='object'),
  ADD COLUMN weight_updated_at timestamptz;
ALTER TABLE goal_history ADD COLUMN estimated_surplus_calories integer NOT NULL DEFAULT 0 CHECK(estimated_surplus_calories>=0);
ALTER TABLE daily_targets ADD COLUMN calculation jsonb, ADD COLUMN calculated_at timestamptz;
CREATE TABLE target_revisions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  target_id uuid NOT NULL REFERENCES daily_targets(id) ON DELETE CASCADE,
  snapshot jsonb NOT NULL,
  archived_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION archive_target() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (OLD.calories, OLD.goal_type, OLD.protein_grams, OLD.fat_grams, OLD.carbohydrate_grams, OLD.calculation)
      IS DISTINCT FROM (NEW.calories, NEW.goal_type, NEW.protein_grams, NEW.fat_grams, NEW.carbohydrate_grams, NEW.calculation)
  THEN
    INSERT INTO target_revisions(target_id,snapshot) VALUES(OLD.id,to_jsonb(OLD) - 'user_id');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER archive_target_changes BEFORE UPDATE ON daily_targets FOR EACH ROW EXECUTE FUNCTION archive_target();

-- Cada edición conserva el documento semanal o diario anterior. El orden de los arrays es el orden de ejecución.
CREATE TABLE workout_versions (
  revision bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  effective_date date NOT NULL,
  kind text NOT NULL CHECK(kind IN ('plan','day')),
  request_id uuid NOT NULL,
  activities jsonb NOT NULL CHECK(jsonb_typeof(activities)='array' AND jsonb_array_length(activities)<=70),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, request_id)
);
CREATE INDEX workout_lookup ON workout_versions(user_id,kind,effective_date DESC,revision DESC);
CREATE INDEX meals_timeline ON meals(user_id,consumed_at DESC,id DESC);
ALTER TABLE meals ADD COLUMN source_draft_id uuid;
CREATE UNIQUE INDEX confirmed_once ON meals(user_id,source_draft_id);
ALTER TABLE meals ADD CONSTRAINT meal_owner UNIQUE (id,user_id);
ALTER TABLE meal_drafts ADD CONSTRAINT draft_owner UNIQUE (id,user_id);
CREATE TABLE meal_images (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  draft_id uuid,
  meal_id uuid,
  storage_path text NOT NULL UNIQUE,
  thumbnail_path text NOT NULL UNIQUE,
  width integer NOT NULL CHECK(width BETWEEN 1 AND 1280),
  height integer NOT NULL CHECK(height BETWEEN 1 AND 1280),
  file_size_bytes integer NOT NULL CHECK(file_size_bytes BETWEEN 1 AND 524288),
  thumbnail_size_bytes integer NOT NULL CHECK(thumbnail_size_bytes BETWEEN 1 AND 98304),
  status text NOT NULL CHECK(status IN ('uploading','ready')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK(num_nonnulls(draft_id,meal_id)=1),
  FOREIGN KEY (draft_id,user_id) REFERENCES meal_drafts(id,user_id) ON DELETE CASCADE,
  FOREIGN KEY (meal_id,user_id) REFERENCES meals(id,user_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX one_draft_photo ON meal_images(draft_id) WHERE status='ready';
CREATE UNIQUE INDEX one_meal_photo ON meal_images(meal_id) WHERE status='ready';
CREATE TABLE image_cleanup (
  id uuid PRIMARY KEY,
  paths text[] NOT NULL,
  due_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION enqueue_image_cleanup() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO image_cleanup(id,paths,due_at) VALUES(OLD.id,ARRAY[OLD.storage_path,OLD.thumbnail_path],
    now() + CASE WHEN OLD.status='uploading' THEN interval '2 minutes' ELSE interval '0' END)
    ON CONFLICT DO NOTHING;
  RETURN OLD;
END $$;
CREATE TRIGGER image_cleanup_on_delete AFTER DELETE ON meal_images FOR EACH ROW EXECUTE FUNCTION enqueue_image_cleanup();
-- Solo el backend propietario de las tablas accede a estos recursos. Sin políticas públicas.
ALTER TABLE workout_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE target_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE meal_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE image_cleanup ENABLE ROW LEVEL SECURITY;
