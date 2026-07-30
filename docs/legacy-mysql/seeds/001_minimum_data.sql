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
ON DUPLICATE KEY UPDATE
  calorie_min_ratio = VALUES(calorie_min_ratio),
  calorie_max_ratio = VALUES(calorie_max_ratio),
  protein_min_ratio = VALUES(protein_min_ratio),
  extreme_low_ratio = VALUES(extreme_low_ratio);
