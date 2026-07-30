INSERT INTO compliance_rules (
  goal_type,
  calorie_min_ratio,
  calorie_max_ratio,
  protein_min_ratio,
  extreme_low_ratio
) VALUES
  ('definition', 0.900, 1.080, 0.900, 0.650),
  ('maintain_weight', 0.900, 1.100, 0.900, 0.700),
  ('gradual_loss', 0.880, 1.100, 0.850, 0.700)
ON CONFLICT (goal_type) DO UPDATE SET
  calorie_min_ratio = EXCLUDED.calorie_min_ratio,
  calorie_max_ratio = EXCLUDED.calorie_max_ratio,
  protein_min_ratio = EXCLUDED.protein_min_ratio,
  extreme_low_ratio = EXCLUDED.extreme_low_ratio;
