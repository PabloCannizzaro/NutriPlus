CREATE TABLE IF NOT EXISTS compliance_rules (
  goal_type VARCHAR(24) PRIMARY KEY
    CHECK (goal_type IN ('definition', 'maintain_weight', 'gradual_loss')),
  calorie_min_ratio NUMERIC(4,3) NOT NULL,
  calorie_max_ratio NUMERIC(4,3) NOT NULL,
  protein_min_ratio NUMERIC(4,3) NOT NULL,
  extreme_low_ratio NUMERIC(4,3) NOT NULL,
  CONSTRAINT chk_compliance_ratios CHECK (
    calorie_min_ratio > 0
    AND calorie_max_ratio >= calorie_min_ratio
    AND protein_min_ratio > 0
    AND extreme_low_ratio > 0
  )
);
