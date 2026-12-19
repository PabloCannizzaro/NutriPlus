import { beforeEach, expect, it, vi } from "vitest";
import { confirmDraft } from "./meals.service.js";
import { execute, rows } from "../../db/pool.js";
import { removeTemporaryImage } from "../../storage/images.js";
import { recalculateDayWithConnection } from "../reports/daily.service.js";

vi.mock("../../db/pool.js", () => ({
  execute: vi.fn(), rows: vi.fn(), inTransaction: (work: (db: object) => unknown) => work({})
}));
vi.mock("../../storage/images.js", () => ({ removeTemporaryImage: vi.fn() }));
vi.mock("../reports/daily.service.js", async importOriginal => ({
  ...await importOriginal<typeof import("../reports/daily.service.js")>(),
  userTimezone: async () => "America/Argentina/Buenos_Aires",
  recalculateDayWithConnection: vi.fn()
}));

const consumedAt = "2026-07-30T01:00:00Z";
const date = new Date(consumedAt);
const imageId = "8c0b0d74-bf04-4609-90cb-1c302413c691";
function draft() {
  vi.mocked(rows)
    .mockResolvedValueOnce([{id:"owner"}])
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([{meal_name:"Tostada",meal_type:"snack",image_path:"example"}])
    .mockResolvedValueOnce([{name:"Pan",estimated_grams:50,calories:120,
      protein_grams:5,carbohydrate_grams:22,fat_grams:1.33,cooking_method:"Tostado",sort_order:0}]);
}
function saved(photo: string | null) {
  vi.mocked(rows).mockResolvedValueOnce([{
    id:"saved",image_id:photo,consumed_at:date,created_at:date,updated_at:date
  }]).mockResolvedValueOnce([]);
}
beforeEach(() => vi.resetAllMocks());

it("guardar sin foto no vincula una subida anterior aunque esté lista",async()=>{
  draft();
  saved(null);
  const result = await confirmDraft("owner","draft",{consumedAt});
  expect(result.imageId).toBeNull();
  expect(vi.mocked(rows).mock.calls.some(([sql])=>sql.includes("UPDATE meal_images"))).toBe(false);
  expect(removeTemporaryImage).toHaveBeenCalledWith("example");
});
it("solo transfiere la imagen confirmada del borrador y propietario correctos",async()=>{
  draft();
  vi.mocked(rows).mockResolvedValueOnce([{id:imageId}]);
  saved(imageId);
  const result = await confirmDraft("owner","draft",{consumedAt,imageId});
  expect(result.imageId).toBe(imageId);
  expect(rows).toHaveBeenCalledWith(expect.stringContaining("draft_id=$2 AND user_id=$3 AND id=$4"),
    [expect.any(String),"draft","owner",imageId],expect.anything());
  expect(recalculateDayWithConnection).toHaveBeenCalledExactlyOnceWith("owner","2026-07-29",expect.anything());
});
it("una foto pendiente interrumpe la confirmación antes de retirar el borrador",async()=>{
  draft();
  vi.mocked(rows).mockResolvedValueOnce([]);
  await expect(confirmDraft("owner","draft",{consumedAt,imageId})).rejects.toMatchObject({code:"PHOTO_PENDING"});
  expect(vi.mocked(execute).mock.calls.some(([sql])=>sql.includes("DELETE FROM meal_drafts"))).toBe(false);
  expect(removeTemporaryImage).not.toHaveBeenCalled();
  expect(recalculateDayWithConnection).not.toHaveBeenCalled();
});
it("reintentar tras una respuesta perdida devuelve lo guardado sin repetir escrituras",async()=>{
  vi.mocked(rows).mockResolvedValueOnce([{id:"owner"}]).mockResolvedValueOnce([{id:"saved"}]);
  saved(imageId);
  const result = await confirmDraft("owner","draft",{consumedAt,imageId});
  expect(result.id).toBe("saved");
  expect(result.imageId).toBe(imageId);
  expect(execute).not.toHaveBeenCalled();
  expect(recalculateDayWithConnection).not.toHaveBeenCalled();
});
