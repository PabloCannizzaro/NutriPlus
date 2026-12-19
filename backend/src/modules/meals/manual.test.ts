import { beforeEach, expect, it, vi } from "vitest";
import { createMealSchema } from "./meals.schemas.js";
import { createMeal } from "./meals.service.js";
import { execute, rows } from "../../db/pool.js";
import { recalculateDayWithConnection } from "../reports/daily.service.js";

vi.mock("../../db/pool.js", () => ({
  execute: vi.fn(), rows: vi.fn(), inTransaction: (work: (db: object) => unknown) => work({})
}));
vi.mock("../reports/daily.service.js", async importOriginal => ({
  ...await importOriginal<typeof import("../reports/daily.service.js")>(),
  userTimezone: async () => "America/Argentina/Buenos_Aires",
  recalculateDayWithConnection: vi.fn()
}));

const requestId = "fedcba98-7654-4321-8aaa-123456789abc";
const input = createMealSchema.parse({
  requestId, mealName: "Sopa", mealType: "dinner", consumedAt: "2026-04-07T01:00:00Z",
  items: [{name:"Calabaza", grams:220, calories:77, proteinGrams:2, carbohydrateGrams:17,
    fatGrams:0.1, cookingMethod:"Hervida"}]
});
const date = new Date(input.consumedAt);
function savedMeal() {
  vi.mocked(rows).mockResolvedValueOnce([{
    id:requestId, meal_name:input.mealName, meal_type:input.mealType,
    consumed_at:date, created_at:date, updated_at:date
  }]).mockResolvedValueOnce([{
    id:"item",name:"Calabaza",grams:220,calories:77,protein_grams:2,
    carbohydrate_grams:17,fat_grams:0.1,cooking_method:"Hervida"
  }]);
}
function insertion(count: number) {
  vi.mocked(execute).mockResolvedValueOnce({rowCount:count} as Awaited<ReturnType<typeof execute>>);
}
beforeEach(() => vi.resetAllMocks());
it("conserva los clientes anteriores y valida los identificadores nuevos", () => {
  expect(createMealSchema.safeParse({...input,requestId:undefined}).success).toBe(true);
  expect(createMealSchema.safeParse({...input,requestId:"inválido"}).success).toBe(false);
});
it("un reintento devuelve la misma comida sin repetir ingredientes ni recalcular dos veces", async () => {
  insertion(1);
  insertion(1);
  insertion(0);
  savedMeal();
  savedMeal();
  const first = await createMeal("a",input);
  expect(await createMeal("a",input)).toEqual(first);
  expect(first.id).toBe(requestId);
  expect(execute).toHaveBeenCalledWith(expect.stringContaining("ON CONFLICT (id) DO NOTHING"),
    expect.arrayContaining([requestId,"a"]),expect.anything());
  expect(vi.mocked(execute).mock.calls.filter(([sql])=>sql.includes("INSERT INTO meal_items"))).toHaveLength(1);
  expect(recalculateDayWithConnection).toHaveBeenCalledExactlyOnceWith("a","2026-04-06",expect.anything());
});
it("no ignora ediciones cuando se reutiliza una solicitud ya confirmada", async () => {
  insertion(0);
  savedMeal();
  await expect(createMeal("a",{...input,items:[{...input.items[0]!,grams:240}]}))
    .rejects.toMatchObject({code:"MEAL_ALREADY_SAVED"});
  expect(execute).toHaveBeenCalledTimes(1);
});
it("una colisión no devuelve la comida de otra cuenta", async () => {
  insertion(0);
  vi.mocked(rows).mockResolvedValueOnce([]);
  await expect(createMeal("b",input)).rejects.toThrow(/no encontrada/);
  expect(rows).toHaveBeenCalledWith(expect.stringContaining("m.user_id=$2"),[requestId,"b"]);
  expect(recalculateDayWithConnection).not.toHaveBeenCalled();
});
