import { describe, expect, it } from "vitest";
import { parseEnvironment } from "./env.js";

describe("configuración de Gemini", () => {
  it("exige GEMINI_API_KEY en producción sin imprimir un valor secreto", () => {
    expect(() =>
      parseEnvironment({
        NODE_ENV: "production",
        GEMINI_API_KEY: ""
      })
    ).toThrow("GEMINI_API_KEY: es obligatoria en producción");
  });

  it("usa gemini-2.5-flash-lite como modelo predeterminado", () => {
    expect(parseEnvironment({ NODE_ENV: "test" }).GEMINI_MODEL).toBe(
      "gemini-2.5-flash-lite"
    );
  });

  it("rechaza por configuración los modelos dedicados a salida de imagen", () => {
    expect(() =>
      parseEnvironment({
        NODE_ENV: "test",
        GEMINI_MODEL: "gemini-ejemplo-image"
      })
    ).toThrow(/no un modelo \*-image/);
  });
});
