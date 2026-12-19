import { DateTime } from "luxon";
import { rows } from "../../db/pool.js";
import { getDashboard } from "../dashboard/dashboard.service.js";
import { getProfileRow } from "../user/user.service.js";
import { schedule } from "../workouts/plan.js";
import type { NutritionContext } from "../../integrations/ai/nutrition-ai.js";

import { cleanText } from "../../shared/clean-text.js";
export { cleanText };

export async function personalizedContext(user: string, thread: string, current: string, question: string): Promise<NutritionContext> {
  const profile = await getProfileRow(user);
  const dashboard = await getDashboard(user);
  const {date, timezone, target, consumed, remaining} = dashboard;
  const [routine, history] = await Promise.all([
    schedule(user,date),
    rows(`SELECT role,left(content,450) AS content FROM consultation_messages m
      JOIN consultation_threads t ON t.id=m.thread_id
      WHERE t.user_id=$1 AND m.thread_id=$2 AND m.id<>$3 ORDER BY m.created_at DESC, m.role ASC LIMIT 6`,[user,thread,current])
  ]);
  const trend = /semana|promedio|últim|historial|evoluci|progreso/i.test(question) ? (await rows(
    `SELECT COUNT(*) AS days,round(avg(calories)) AS kcal,round(avg(protein_grams)) AS protein,
      (SELECT max(weight_kg)-min(weight_kg) FROM weight_records WHERE user_id=$1 AND recorded_at>=now()-interval '7 days') AS weight_range
     FROM daily_summaries WHERE user_id=$1 AND summary_date BETWEEN $2::date-6 AND $2 AND meal_count>0`,[user,date]))[0] : undefined;
  const age = profile.birth_date ? Math.floor(DateTime.fromISO(date).diff(DateTime.fromISO(String(profile.birth_date).slice(0,10)),"years").years) : null;
  const {food, avoid, restrictions, allergies, meals, schedule:hours, surplusPercent, professionalReview} = profile.preferences;
  const facts = {
    age, targetWeight:profile.target_weight_kg, food, avoid, restrictions, allergies, meals, hours,
    surplusPercent:profile.goal_type === "muscle_gain" ? surplusPercent ?? 5 : undefined, professionalReview,
    target,consumed,remaining,mealCount:dashboard.mealCount,source:dashboard.calculation?.source,
    active:dashboard.calculation?.recorded, projected:dashboard.calculation?.planned, trend,
    thread:history.reverse().map(m=>[m.role,cleanText(m.content).slice(0,300)]),
    week:routine.week.activities.slice(0,14).map(a=>[a.weekday,a.name.slice(0,40),a.minutes]),

    recent:dashboard.recentMeals.map(m=>[m.mealName,m.totals.calories,DateTime.fromISO(m.consumedAt).setZone(timezone).toFormat("HH:mm")]),
    today:routine.day.activities.slice(0,6).map(a=>[a.name,a.status,a.actualMinutes ?? a.minutes,a.groups.slice(0,4),a.intensity,a.exercises.slice(0,5).map(e=>e.name)]),

  };
  return {userId:user,goal:profile.goal_type,heightCm:profile.height_cm,weightKg:profile.current_weight_kg,
    activityLevel:profile.activity_level,primaryExercise:cleanText(profile.primary_exercise ?? "") || null,
    strengthTraining:profile.strength_training,daysPerWeek:profile.days_per_week,remaining,
    facts:boundedFacts(facts)};
}

function boundedFacts(data: {thread:unknown[],week:unknown[],recent:unknown[],today:unknown[]}) {
  const encode = () => JSON.stringify(data,(_,value)=>typeof value==="string" ? cleanText(value) : value);
  for (const list of [data.week,data.recent,data.today,data.thread]) {
    while (list.length && encode().length>6000) {
      if(list===data.thread) list.shift();
      else list.pop();
    }
  }
  return encode();
}
