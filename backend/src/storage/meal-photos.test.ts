import { readFileSync, readdirSync } from "node:fs";
import { expect, it, vi, afterEach } from "vitest";
import { inspectPhoto, savePhoto, readPhoto } from "./meal-photos.js";
import { execute,rows } from "../db/pool.js";
vi.mock("../db/pool.js",()=>({execute:vi.fn(),rows:vi.fn(),inTransaction:vi.fn()}));

const bytes=readFileSync(new URL("./sample.test.webp",import.meta.url));
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();vi.resetAllMocks()});
it("acepta la miniatura de Android y rechaza archivos truncados y alterados",()=>{
  expect(inspectPhoto(bytes,true)).toEqual({width:320,height:240});
  const large=Buffer.from(bytes);
  large.writeUInt16LE(1290,26);
  for(const invalid of [Buffer.alloc(10),bytes.subarray(0,bytes.length-1),large,Buffer.concat([bytes,bytes])])
    expect(()=>inspectPhoto(invalid,false)).toThrow();
});
it("omite Storage cuando no hay coincidencia de dueño",async()=>{
  vi.mocked(rows).mockResolvedValue([]);
  const request=vi.fn();
  vi.stubGlobal("fetch",request);
  await expect(readPhoto("u","m","i",true)).rejects.toThrow();
  expect(rows).toHaveBeenCalledWith(expect.stringContaining("user_id=$1"),["u","m","i"]);
  expect(request).not.toHaveBeenCalled();
});
it("compensa fallos de la segunda escritura sin quitar la foto anterior",async()=>{
  vi.stubEnv("SUPABASE_URL","https://example.supabase.co");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY","test-only");
  vi.stubGlobal("fetch",vi.fn().mockResolvedValueOnce({ok:true}).mockRejectedValueOnce(new Error()));
  vi.mocked(execute).mockResolvedValue({rowCount:1} as Awaited<ReturnType<typeof execute>>);
  await expect(savePhoto("u","meal","m",bytes,bytes)).rejects.toThrow(/foto/);
  expect(execute).toHaveBeenLastCalledWith(expect.stringContaining("status='uploading'"),[expect.any(String),"u"]);
});
if(process.env.CHECK_SYNTHETIC==="1") it("valida los seis archivos sintéticos del emulador",()=>{
  const dir="node_modules/.cache/examples/";
  const files=readdirSync(dir);
  expect(files).toHaveLength(6);
  for (const file of files) inspectPhoto(readFileSync(dir+file),Number(file.slice(2,-5))<=320);
});
