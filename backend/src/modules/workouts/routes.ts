import { Router } from "express";
import { z } from "zod";
import { DateTime } from "luxon";
import { execute, inTransaction, rows } from "../../db/pool.js";
import type { AuthenticatedRequest } from "../../shared/types.js";
import { AppError } from "../../shared/app-error.js";
import { change, summarize } from "./workouts.js";
import { schedule } from "./plan.js";
import { recalculateDayWithConnection, userTimezone } from "../reports/daily.service.js";

export const workouts = Router();
const owner = (request: unknown) => (request as AuthenticatedRequest).auth.userId;
workouts.get("/day", async (req,res) => {
  const user = owner(req);
  const date = z.iso.date().parse(req.query.date);
  const data = await schedule(user,date);
  const [target] = await rows("SELECT calculation FROM daily_targets WHERE user_id=$1 AND target_date=$2",[user,date]);
  res.json({...data, summary:summarize(data.day.activities,target?.calculation?.inputs?.weightKg ?? null)});
});

for (const kind of ["plan","day"] as const) {
  workouts.put("/"+kind, async (req,res) => {
    const user = owner(req);
    const body = change.parse(req.body);
    const date = DateTime.fromISO(body.date,{zone:await userTimezone(user)});
    const today = DateTime.now().setZone(date.zoneName!).startOf("day");
    if (!date.isValid || (kind === "plan" && body.date !== today.toISODate()) ||
        body.activities.some(a => kind === "plan" ? a.status !== "planned" || a.additional || a.actualMinutes != null ||
          a.exercises.some(e=>e.done || e.sets.some(s=>s.done)) :
          a.weekday !== date.weekday || (date > today && ["completed","in_progress"].includes(a.status)))) {
      throw new AppError(422,"INVALID_DAY","Revisá la fecha y el estado de la actividad");
    }
    await inTransaction(async db => {
      await rows("SELECT user_id FROM user_profiles WHERE user_id=$1 FOR UPDATE",[user],db);
      const [previous] = await rows(
        "SELECT (kind=$3 AND effective_date=$4 AND activities=$5::jsonb) AS same FROM workout_versions WHERE user_id=$1 AND request_id=$2",
        [user,body.requestId,kind,body.date,JSON.stringify(body.activities)],db);
      if (previous?.same) return;
      if (previous) throw new AppError(409,"REQUEST_CONFLICT","Ya se utilizó esta solicitud para otro cambio.");
      const current = await schedule(user,body.date,db);
      if ((kind === "plan" ? current.week : current.day).revision !== body.revision)
        throw new AppError(409,"STALE_PLAN","El entrenamiento cambió. Volvé a cargarlo.");
      await execute(`INSERT INTO workout_versions(user_id,effective_date,kind,request_id,activities)
        VALUES ($1,$2,$3,$4,$5::jsonb)`,[user,body.date,kind,body.requestId,JSON.stringify(body.activities)],db);
      if (kind === "plan") {
        const count = new Set(body.activities.map(a => a.weekday)).size;
        const average = count ? Math.round(body.activities.reduce((n,a) => n+a.minutes,0)/count) : 0;
        await execute(`UPDATE exercise_profiles SET exercises=$2,days_per_week=$3,strength_training=$4,
          session_minutes=$5 WHERE user_id=$1`,[user,count>0,count,body.activities.some(a => a.kind==="strength"),Math.min(600,average)],db);
      }
      await recalculateDayWithConnection(user,body.date,db);
    });
    res.json(await schedule(user,body.date));
  });
}
