import { z } from "zod";

const note = z.string().trim().max(300);
const name = z.string().trim().min(1).max(90);
const groups = z.array(name).max(16);
const set = z.object({
  reps: z.number().int().positive().max(5000).optional(),
  load: z.number().min(0).max(1500).optional(),
  unit: z.enum(["kg","lb"]).default("kg"),
  seconds: z.number().int().positive().max(43200).optional(),
  rest: z.number().int().min(0).max(3600).optional(),
  rpe: z.number().min(1).max(10).optional(),
  rir: z.number().int().min(0).max(20).optional(),
  done: z.boolean()
}).refine(s => s.reps || s.seconds, "Indicá repeticiones o duración");
const exercise = z.object({
  name, type: name, primary: groups, secondary: groups, notes: note.optional(),
  done: z.boolean(), sets: z.array(set).max(40)
});
const duration = z.number().int().min(1).max(720);
export const activity = z.object({
  id: z.uuid(), weekday: z.number().int().min(1).max(7),
  kind: z.enum(["strength","cardio","sport"]), name, groups, exercises: z.array(exercise).max(40),
  status: z.enum(["planned","in_progress","completed","skipped","cancelled"]),
  additional: z.boolean(), minutes: duration, actualMinutes: duration.optional(),
  intensity: z.enum(["light","moderate","vigorous"]),
  time: z.iso.time({ precision: -1 }).optional(), notes: note.optional(),
  distance: z.number().positive().max(1000).optional(),
  speed: z.number().positive().max(150).optional(),
  grade: z.number().min(-20).max(40).optional(),
  pace: z.number().positive().max(180).optional(), resistance: z.number().min(0).max(500).optional(),
  watts: z.number().min(0).max(3000).optional(), bpm: z.number().int().min(25).max(250).optional(),
  machine: z.number().min(0).max(10000).optional(), device: z.number().min(0).max(10000).optional(),
  source: z.enum(["estimate","machine","device"])
}).refine(a => a.status !== "completed" || a.actualMinutes != null, "Falta la duración real")
  .refine(a => a.source === "estimate" || a[a.source] != null, "Faltan las calorías de la fuente seleccionada");

export type Activity = z.infer<typeof activity>;
export const change = z.object({
  date: z.iso.date(), revision: z.number().int().nonnegative(), requestId: z.uuid(),
  activities: z.array(activity).max(70)
}).refine(v => new Set(v.activities.map(a => a.id)).size === v.activities.length, "Actividad repetida")
  .refine(v => [1,2,3,4,5,6,7].every(day => v.activities.filter(a => a.weekday === day)
    .reduce((n,a) => n + (a.status === "completed" ? a.actualMinutes! : a.minutes),0) <= 1440),
    "Revisá la duración del día");

export function met(a: Activity): number | null {
  if (a.kind === "strength") return a.intensity === "vigorous" ? 6 : a.intensity === "light" ? 3 : 3.5;
  if (["Caminata","Caminata en cinta","Caminata inclinada"].includes(a.name)) {
    if (a.speed == null) return a.grade || a.name!=="Caminata" ? null : 3.8;
    const m = a.speed * 1000 / 60;
    if (a.name==="Caminata inclinada" && a.grade==null) return null;
    const grade = a.grade ?? 0;
    if (m < 50 || m > 100 || grade < 0 || grade > 15) return null;
    return (3.5 + 0.1*m + 1.8*m*grade/100) / 3.5;
  }
  const vigorous = a.intensity === "vigorous";
  const factors: Record<string,number> = {
    "Elíptico": vigorous ? 9 : 5, "Bicicleta fija": 6.8, "Escaladora": 9.3,
    "Tenis": vigorous ? 8 : 6.8, "Básquet": 7.5, "Remo": vigorous ? 7.3 : 5,
    "Fútbol": vigorous ? 9.5 : 7, "Carrera": 7.5, "Running": 7.5,
    "Bicicleta exterior": 7, "Ciclismo": 7, "Natación": 6, "Senderismo": 6
  };
  return Object.hasOwn(factors,a.name) ? factors[a.name]! : null;
}

export function volume(a: Activity) {
  return a.exercises.reduce((v,e) => v + e.sets.reduce((n,s) =>
    n + (s.done && s.load && s.reps ? s.load * s.reps * (s.unit === "lb" ? 0.45359237 : 1) : 0),0),0);
}

export function summarize(activities: Activity[], kg: number | null) {
  let planned = 0, recorded = 0, minutes = 0, cardio = 0, volumeKg = 0, unknown = 0;
  for (const a of activities) {
    if (a.status === "skipped" || a.status === "cancelled") continue;
    const done = a.status === "completed";
    const duration = done ? a.actualMinutes! : a.minutes;
    if (done) {
      minutes += duration;
      if (a.kind === "cardio") cardio += duration;
      volumeKg += volume(a);
    }
    const factor = met(a);
    // Reported device / machine values must be active energy, never both.
    const energy = a.source !== "estimate" ? a[a.source] :
      kg && factor ? (factor - 1) * 3.5 * kg / 200 * duration : null;
    if (energy == null) unknown++;
    else if (done) recorded += energy;
    else planned += energy;
  }
  return { planned: Math.round(planned), recorded: Math.round(recorded), minutes, cardio,
    volumeKg: Math.round(volumeKg), unknown };
}
