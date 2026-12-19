import { beforeEach, expect, it, vi } from "vitest";
import { execute, rows, inTransaction } from "../../db/pool.js";
import { createConsultation } from "./consultations.service.js";
import { textConsultationSchema } from "./consultations.schemas.js";
import { AppError } from "../../shared/app-error.js";

const {consult, db} = vi.hoisted(() => ({consult:vi.fn(), db:{}}));
vi.mock("../../db/pool.js",()=>({
  rows:vi.fn(), execute:vi.fn(), inTransaction:vi.fn(async work=>work(db))
}));
vi.mock("../../integrations/ai/nutrition-ai.js",()=>({getNutritionAi:()=>({consult})}));
vi.mock("./context.js",()=>({personalizedContext:async()=>({}),cleanText:(s:string)=>s}));
vi.mock("../../storage/images.js",()=>({detectImageMime:vi.fn()}));
const input = {userId:"qa",message:"QA local",requestId:"ed266e8c-eec2-4a47-bd65-f26dca0fdc56"};
const pair = {thread_id:"thread",question:input.message,answer:"OK"};
beforeEach(()=>{
  vi.clearAllMocks();
  vi.mocked(rows).mockResolvedValue([]);
  consult.mockResolvedValue("OK");
});

it("no deja conversaciones ni preguntas huérfanas si Gemini falla y permite reintentar",async()=>{
  consult.mockRejectedValueOnce(new AppError(503,"AI_MODEL_UNAVAILABLE","QA"));
  await expect(createConsultation(input)).rejects.toMatchObject({code:"AI_MODEL_UNAVAILABLE"});
  expect(inTransaction).not.toHaveBeenCalled();
  expect(execute).not.toHaveBeenCalled();
  const saved=await createConsultation(input);
  expect(consult).toHaveBeenCalledTimes(2);
  expect(consult).toHaveBeenCalledWith(input.message,null,{});
  expect(inTransaction).toHaveBeenCalledTimes(1);
  expect(execute).toHaveBeenCalledTimes(2);
  expect(execute).toHaveBeenNthCalledWith(1,expect.stringContaining("INSERT INTO consultation_threads"),
    [saved.threadId,input.userId,input.message],db);
  expect(execute).toHaveBeenNthCalledWith(2,expect.stringContaining("'assistant'"),
    [saved.userMessage.id,saved.threadId,input.message,false,saved.assistantMessage.id,"OK"],db);
  vi.mocked(rows).mockResolvedValueOnce([{...pair,thread_id:saved.threadId}]);
  expect(await createConsultation(input)).toEqual(saved);
  expect(consult).toHaveBeenCalledTimes(2);
  expect(execute).toHaveBeenCalledTimes(2);
});

it("respeta el hilo seleccionado y sus permisos",async()=>{
  await expect(createConsultation({...input,threadId:"other"})).rejects.toMatchObject({statusCode:404});
  expect(consult).not.toHaveBeenCalled();
  expect(execute).not.toHaveBeenCalled();
});

it("rechaza reutilizar el ID con otra pregunta o hilo",async()=>{
  vi.mocked(rows).mockResolvedValue([pair]);
  for(const change of [{message:"distinto"},{threadId:"other"}]){
    await expect(createConsultation({...input,...change})).rejects.toMatchObject({statusCode:409});
  }
  expect(consult).not.toHaveBeenCalled();
});

it("recupera el par ganador si el commit simultáneo provoca una colisión",async()=>{
  vi.mocked(rows).mockResolvedValueOnce([]).mockResolvedValueOnce([pair]);
  vi.mocked(inTransaction).mockRejectedValueOnce({code:"23505"});
  expect((await createConsultation(input)).threadId).toBe(pair.thread_id);
});

it("separa usuarios, acepta clientes anteriores y valida el UUID",async()=>{
  expect(textConsultationSchema.safeParse({message:"QA"}).success).toBe(true);
  expect(textConsultationSchema.safeParse({...input,requestId:"bad"}).success).toBe(false);
  const first=await createConsultation(input);
  const other=await createConsultation({...input,userId:"other"});
  expect(first.userMessage.id).not.toBe(other.userMessage.id);
  expect(first.assistantMessage.id).not.toBe(other.assistantMessage.id);
  const legacy={message:"QA",userId:"qa"};
  expect((await createConsultation(legacy)).userMessage.id).not.toBe((await createConsultation(legacy)).userMessage.id);
});
