import { describe, expect, it } from "vitest";
import { activity, change, met, summarize, volume } from "./workouts.js";
import { updateGoalSchema } from "../user/user.schemas.js";

const walk = activity.parse({
  id:"00000000-0000-4000-8000-000000000001",weekday:1,kind:"cardio",name:"Caminata",
  intensity:"moderate",status:"planned",minutes:60,speed:5,grade:8,additional:false,
  source:"estimate",exercises:[],groups:[],time:"07:30"
});
describe("actividad",()=>{
  it("separa previsto, real, descanso y omitido",()=>{
    expect(summarize([walk],80)).toMatchObject({planned:488,recorded:0,minutes:0});
    expect(summarize([{...walk,status:"completed",actualMinutes:30}],80))
      .toMatchObject({planned:0,recorded:244,minutes:30,cardio:30});
    expect(summarize([{...walk,status:"skipped"},{...walk,status:"cancelled"}],80)).toEqual(summarize([],80));
    expect(summarize([{...walk,status:"in_progress"}],80).recorded).toBe(0);
  });
  it("elige una sola fuente incluso sin peso",()=>{
    const done={...walk,status:"completed" as const,actualMinutes:40,machine:300,device:250};
    expect(summarize([{...done,source:"device"}],null).recorded).toBe(250);
    expect(summarize([{...done,source:"machine"}],80).recorded).toBe(300);
    expect(summarize([done],null).unknown).toBe(1);
  });
  it("no extrapola pendientes, velocidades ni deportes",()=>{
    expect(met({...walk,grade:-1})).toBeNull();
    expect(met({...walk,speed:10})).toBeNull();
    expect(met({...walk,kind:"sport",name:"Otro"})).toBeNull();
  });
  it("suma solo las series marcadas y convierte libras",()=>{
    const a=activity.parse({...walk,kind:"strength",exercises:[{name:"Remo",type:"Carga",
      primary:[],secondary:[],done:false,sets:[{load:100,reps:5,unit:"lb",done:true},{load:200,reps:5,done:false}]}]});
    expect(volume(a)).toBeCloseTo(226.796,2);
    expect(summarize([a],80).volumeKg).toBe(0);
  });
  it("rechaza duplicados, datos incompletos y cantidades imposibles",()=>{
    expect(change.safeParse({date:"2026-01-01",revision:0,requestId:walk.id,activities:[walk,walk]}).success).toBe(false);
    for (const patch of [{minutes:-1},{source:"device"},{weekday:8},{status:"completed"},{bpm:300}])
      expect(activity.safeParse({...walk,...patch}).success).toBe(false);
  });
  it("valida la consistencia y confirmación del objetivo manual",()=>{
    const input={confirmed:true,useRecommendation:false,goalType:"muscle_gain",calories:2000,proteinGrams:120,carbohydrateGrams:200,fatGrams:80};
    expect(updateGoalSchema.safeParse(input).success).toBe(true);
    expect(updateGoalSchema.safeParse({...input,confirmed:false}).success).toBe(false);
    expect(updateGoalSchema.safeParse({...input,calories:2400}).success).toBe(false);
  });
});
