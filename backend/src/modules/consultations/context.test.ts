import { expect, it, vi } from "vitest";
import { personalizedContext } from "./context.js";
import { rows } from "../../db/pool.js";
import { buildMealAnalysisPrompt,buildConsultationPrompt } from "../../integrations/ai/nutrition-ai.prompts.js";
vi.mock("../../db/pool.js",()=>({rows:vi.fn()}));
vi.mock("../user/user.service.js",()=>({getProfileRow:async()=>({
  email:"private@example.invalid",goal_type:"muscle_gain",birth_date:"1990-01-01",
  preferences:{allergies:"nueces",food:"private@example.invalid"}
})}));
vi.mock("../dashboard/dashboard.service.js",()=>({getDashboard:async()=>({
  date:"2026-10-01",recentMeals:[],mealCount:0
})}));
vi.mock("../workouts/plan.js",()=>({schedule:async()=>({week:{activities:[]},day:{activities:[]}})}));
it("acota el historial por hilo, omite identificadores y separa análisis de consulta",async()=>{
  vi.mocked(rows).mockResolvedValueOnce([{role:"user",content:"¿Cuánto pollo?"}]);
  const context=await personalizedContext("owner-id","thread","current","¿Y arroz?");
  expect(rows).toHaveBeenCalledTimes(1);
  expect(rows).toHaveBeenCalledWith(expect.stringContaining("t.user_id=$1 AND m.thread_id=$2"),["owner-id","thread","current"]);
  const prompt=buildConsultationPrompt("¿Y arroz?",context);
  expect(prompt).toContain("pollo");
  expect(prompt).toContain("nueces");
  expect(prompt).not.toMatch(/owner-id|private@|1990/);
  expect(buildMealAnalysisPrompt("pollo",context,false)).toBe(buildMealAnalysisPrompt("pollo",{...context,goal:"definition"},false));
});
