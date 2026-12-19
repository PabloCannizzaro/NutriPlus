import { expect, it, vi, beforeEach } from "vitest";
import type { PoolClient } from "pg";
import { personalize } from "./target.js";
import { schedule } from "./plan.js";
import { recalculateDayWithConnection } from "../reports/daily.service.js";
import { execute,rows } from "../../db/pool.js";
import { filters,timeline } from "../meals/timeline.js";
import { DateTime } from "luxon";

vi.mock("../../db/pool.js",()=>({execute:vi.fn(),rows:vi.fn(),inTransaction:vi.fn()}));
const db={} as PoolClient;
beforeEach(()=>vi.resetAllMocks());
it("no aplica el objetivo actual antes de la primera referencia",async()=>{
  vi.mocked(rows).mockResolvedValue([]).mockResolvedValueOnce([{timezone:"UTC"}])
    .mockResolvedValueOnce([{meal_count:0}]);
  await recalculateDayWithConnection("a","2010-02-02",db);
  expect(execute).toHaveBeenCalledTimes(1);
  expect(execute).toHaveBeenCalledWith(expect.stringContaining("INSERT INTO daily_summaries"),expect.anything(),db);
  expect(rows).toHaveBeenCalledWith(expect.stringContaining("effective_from <= $2"),["a","2010-02-02"],db);
});
it("conserva macros manuales e inputs históricos ante cambios de perfil",async()=>{
  const inputs={weightKg:60,heightCm:170,ageAtDate:28,biologicalSex:"female",activityLevel:"light",goalType:"gradual_loss"};
  vi.mocked(rows).mockResolvedValue([]).mockResolvedValueOnce([{
    calculation:{inputs,zone:"UTC",manual:true,eligible:true},current_weight_kg:90,calories:1800,
    protein_grams:100,carbohydrate_grams:215,fat_grams:60
  }]);
  await personalize("u","2024-04-01","Europe/Madrid",db);
  const args=vi.mocked(execute).mock.calls[0]![1]!;
  expect(args.slice(2,6)).toEqual([1800,100,215,60]);
  expect(JSON.parse(String(args[6]))).toMatchObject({source:"manual",inputs,zone:"UTC"});
});
it("el descanso explícito prevalece sobre la rutina",async()=>{
  vi.mocked(rows).mockResolvedValueOnce([{revision:5,activities:[{weekday:1}]}]).mockResolvedValueOnce([{revision:6,activities:[]}]);
  const result=await schedule("u","2024-04-01");
  expect(result.day).toEqual({revision:6,activities:[]});
});
it("filtra por dueño, usa el día local de 23 horas y conserva microsegundos en el cursor",async()=>{
  const item={date:"2024-03-10",instant:"2024-03-10T15:00:00.123456Z",id:"00000000-0000-4000-8000-000000000001"};
  vi.mocked(rows).mockResolvedValueOnce([{timezone:"America/New_York"}]).mockResolvedValueOnce([item,item])
    .mockResolvedValueOnce([{date:item.date,calories:850}]);
  const page=await timeline("a",filters.parse({from:item.date,to:item.date,type:"lunch",image:"with",search:"pollo",limit:"1"}));
  expect(page.next).toBe(item.instant+"_"+item.id);
  expect(page.meals).toHaveLength(1);
  const args=vi.mocked(rows).mock.calls[1]![1]!;
  expect(args.slice(4,7)).toEqual(["lunch",true,"pollo"]);
  expect(args[0]).toBe("a");
  expect(DateTime.fromJSDate(args[3] as Date).diff(DateTime.fromJSDate(args[2] as Date),"hours").hours).toBe(23);
  expect(filters.safeParse({cursor:page.next}).success).toBe(true);
  expect(filters.safeParse({from:"2024-04-01",to:"2024-03-31"}).success).toBe(false);
  expect(filters.safeParse({limit:500}).success).toBe(false);
});
