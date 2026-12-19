import { DateTime } from "luxon";
import { type DbExecutor, rows } from "../../db/pool.js";
import type { Activity } from "./workouts.js";

export interface Version { revision: number; activities: Activity[] }

export async function schedule(user: string, date: string, db?: DbExecutor) {
  const weekday = DateTime.fromISO(date, {zone:"utc"}).weekday;
  const [plan, override] = await Promise.all([
    rows<Version>("SELECT revision,activities FROM workout_versions WHERE user_id=$1 AND kind='plan' AND effective_date<=$2 ORDER BY effective_date DESC,revision DESC LIMIT 1", [user,date],db),
    rows<Version>("SELECT revision,activities FROM workout_versions WHERE user_id=$1 AND kind='day' AND effective_date=$2 ORDER BY revision DESC LIMIT 1", [user,date],db)
  ]);
  const week = plan[0] ?? { revision:0, activities:[] };
  const day = override[0] ?? {revision:week.revision, activities:week.activities.filter(a => a.weekday === weekday)};
  return {week, day, date, configured: !!(plan.length || override.length)};
}
