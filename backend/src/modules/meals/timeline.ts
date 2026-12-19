import { z } from "zod";
import { rows } from "../../db/pool.js";
import { mealTypeSchema } from "../../shared/validation.js";
import { userTimezone } from "../reports/daily.service.js";
import { localDateRange } from "./meals.service.js";

export const filters = z.object({
  from:z.iso.date().optional(), to:z.iso.date().optional(),
  type:mealTypeSchema.optional(), image:z.enum(["with","without"]).optional(),
  search:z.string().trim().max(90).optional(),
  cursor:z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z_[a-f0-9-]{36}$/).optional(),
  limit:z.coerce.number().int().min(1).max(50).default(30)
}).refine(f=>!f.from || !f.to || f.from<=f.to);

export async function timeline(user:string,f:z.infer<typeof filters>) {
  const zone = await userTimezone(user);
  const [time,id] = f.cursor?.split("_") ?? [];
  if (time) z.iso.datetime().parse(time);
  if (id) z.uuid().parse(id);
  const result = await rows(`WITH filtered AS (
    SELECT m.*,i.id AS image_id,(m.consumed_at AT TIME ZONE $2)::date AS local_day
    FROM meals m LEFT JOIN meal_images i ON i.meal_id=m.id AND i.user_id=m.user_id AND i.status='ready'
    WHERE m.user_id=$1 AND ($3::timestamptz IS NULL OR m.consumed_at >= $3)
      AND ($4::timestamptz IS NULL OR m.consumed_at < $4)
      AND ($5::text IS NULL OR m.meal_type=$5)
      AND ($6::boolean IS NULL OR (i.id IS NOT NULL)=$6)
      AND ($7::text IS NULL OR strpos(lower(m.meal_name),lower($7))>0 OR EXISTS
        (SELECT 1 FROM meal_items x WHERE x.meal_id=m.id AND strpos(lower(x.name),lower($7))>0))
  )
  SELECT *,to_char(local_day,'YYYY-MM-DD') AS date,
    to_char(consumed_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS instant
  FROM filtered WHERE $8::timestamptz IS NULL OR local_day < ($8 AT TIME ZONE $2)::date OR
      (local_day=($8 AT TIME ZONE $2)::date AND (consumed_at,id)>($8,$9::uuid))
  ORDER BY local_day DESC,consumed_at,id LIMIT $10`,
    [user,zone,f.from ? localDateRange(f.from,zone).start : null,f.to ? localDateRange(f.to,zone).end : null,
      f.type ?? null,f.image ? f.image==="with" : null,f.search || null,time ?? null,id ?? null,f.limit+1]);
  const page = result.slice(0,f.limit);
  const last = page.at(-1);
  // Full local-day totals, independent of filters and cursor boundaries.
  const dates = [...new Set(page.map(m=>m.date))];
  const summaries = dates.length ? await rows(
    `SELECT to_char((consumed_at AT TIME ZONE $2)::date,'YYYY-MM-DD') AS date,
      sum(total_calories) AS calories,sum(total_protein_grams) AS "proteinGrams",
      sum(total_carbohydrate_grams) AS "carbohydrateGrams",sum(total_fat_grams) AS "fatGrams"
      FROM meals WHERE user_id=$1 AND (consumed_at AT TIME ZONE $2)::date=ANY($3::date[])
      GROUP BY (consumed_at AT TIME ZONE $2)::date`,[user,zone,dates]) : [];
  return {timezone:zone,totals:Object.fromEntries(summaries.map(s=>[s.date,s])),next:last && result.length>f.limit ? last.instant+"_"+last.id : null,
    meals:page.map(m=>({id:m.id,mealName:m.meal_name,mealType:m.meal_type,consumedAt:m.instant,
      imageId:m.image_id,date:m.date,totals:{calories:m.total_calories,proteinGrams:m.total_protein_grams,
        carbohydrateGrams:m.total_carbohydrate_grams,fatGrams:m.total_fat_grams}}))};
}
