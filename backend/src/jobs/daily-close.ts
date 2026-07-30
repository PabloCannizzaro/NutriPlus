import type { QueryResultRow } from "pg";
import { DateTime } from "luxon";
import { rows } from "../db/pool.js";
import { recalculateDay } from "../modules/reports/daily.service.js";

interface UserTimezoneRow extends QueryResultRow {
  user_id: string;
  timezone: string;
}

export async function closeDueDays(): Promise<number> {
  const users = await rows<UserTimezoneRow>("SELECT user_id, timezone FROM user_profiles");
  for (const user of users) {
    const yesterday = DateTime.now().setZone(user.timezone).minus({ days: 1 }).toISODate()!;
    await recalculateDay(user.user_id, yesterday, true);
  }
  return users.length;
}
