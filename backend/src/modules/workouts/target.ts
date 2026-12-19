import type { PoolClient } from "pg";
import { DateTime } from "luxon";
import { execute, rows } from "../../db/pool.js";
import { calculateNutrition, type NutritionCalculationInput } from "../user/nutrition-calculator.js";
import { schedule } from "./plan.js";
import { volume, summarize } from "./workouts.js";

export async function personalize(user: string,date: string,zone: string,db: PoolClient) {
  const [row] = await rows(`SELECT t.*,p.current_weight_kg,p.height_cm,p.biological_sex,p.preferences,
    to_char(p.birth_date,'YYYY-MM-DD') AS dob,p.activity_level,e.strength_training,g.is_manual,
    g.goal_type AS current_goal,g.calories AS base_kcal,g.protein_grams AS base_p,g.carbohydrate_grams AS base_c,g.fat_grams AS base_f
    FROM daily_targets t JOIN user_profiles p USING(user_id) JOIN exercise_profiles e USING(user_id)
    JOIN user_goals g USING(user_id) WHERE t.user_id=$1 AND t.target_date=$2 FOR UPDATE OF t`,[user,date],db);
  if (!row) return;
  const today = DateTime.now().setZone(zone).toISODate()!;
  const old = date < today;
  // Never reconstruct an old profile from today's measurements.
  const historical = old && !row.calculation?.inputs;
  const [record] = historical ? await rows(
    "SELECT weight_kg FROM weight_records WHERE user_id=$1 AND recorded_at < (($2::date+1)::timestamp AT TIME ZONE $3) ORDER BY recorded_at DESC LIMIT 1",
    [user,date,zone],db) : [];

  const data = await schedule(user,date,db);
  const inputs: NutritionCalculationInput = old ? row.calculation?.inputs : {
    ageAtDate:row.dob ? Math.floor(DateTime.fromISO(date).diff(DateTime.fromISO(row.dob),"years").years) : 0, biologicalSex:row.biological_sex, heightCm:row.height_cm, weightKg:row.current_weight_kg,
    activityLevel:row.activity_level, exercises:data.configured, strengthTraining:row.strength_training,
    sessionMinutes:0, daysPerWeek:new Set(data.week.activities.map(a=>a.weekday)).size,
    goalType:row.current_goal, today:date, surplusPercent:row.preferences.surplusPercent ?? 5,
    preserveMuscle:!!row.preferences.preserveMuscle,professionalReview:!!row.preferences.professionalReview
  };
  const manual = old ? row.calculation?.manual ?? false : row.is_manual;
  const eligible = old ? row.calculation?.eligible ?? false : !!row.preferences.dailyOnly;
  const summary = summarize(data.day.activities,historical ? record?.weight_kg ?? null : inputs.weightKg);
  const { planned,recorded } = summary;
  let estimate;
  if (!historical && (inputs.ageAtDate || inputs.birthDate) && inputs.heightCm && inputs.weightKg && eligible) {
    try { estimate = calculateNutrition({...inputs,activityCalories:planned+recorded}); }
    catch { /* Invalid or incomplete profiles keep their saved reference. */ }
  }
  const auto = manual ? undefined : estimate;
  const snapshot = {
    version:2, zone:old ? row.calculation?.zone ?? zone : zone, inputs, manual, eligible,
    source: manual ? "manual" : auto ? "automatic" : "reference",
    maintenance:estimate?.maintenanceCalories ?? null, resting:estimate?.restingCalories ?? null,
    activityCredit:estimate?.activityCredit ?? null, adjustment:auto ? auto.calories-auto.maintenanceCalories : null,
    activities:data.day.activities.map(a=>({name:a.name,status:a.status,groups:a.groups,kind:a.kind,
      source:a.source,additional:a.additional,
      exercises:a.status==="completed" ? a.exercises.filter(e=>e.done || e.sets.some(s=>s.done)).map(e=>({
        name:e.name, sets:e.sets.filter(s=>s.done).length, volumeKg:Math.round(volume({...a,exercises:[e]}))
      })) : [],
      minutes:a.status==="completed" ? a.actualMinutes : a.minutes})),
    ...summary, configured:data.configured, plan:data.week.revision, day:data.day.revision
  };
  await execute(`UPDATE daily_targets SET calories=$3,protein_grams=$4,carbohydrate_grams=$5,fat_grams=$6,
     goal_type=$8,calculation=$7::jsonb,calculated_at=now() WHERE user_id=$1 AND target_date=$2
     AND (goal_type<>$8 OR calculation IS DISTINCT FROM $7::jsonb OR calories<>$3 OR protein_grams<>$4 OR carbohydrate_grams<>$5 OR fat_grams<>$6)`,
    [user,date,auto?.calories ?? (old ? row.calories : row.base_kcal),
      auto?.proteinGrams ?? (old ? row.protein_grams : row.base_p),
      auto?.carbohydrateGrams ?? (old ? row.carbohydrate_grams : row.base_c),
      auto?.fatGrams ?? (old ? row.fat_grams : row.base_f),JSON.stringify(snapshot),old ? row.goal_type : row.current_goal],db);
}
