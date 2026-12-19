import { describe, expect, it } from "vitest";
import { parseEnvironment } from "./env.js";

describe("configuración de entorno", () => {
  it("exige GEMINI_API_KEY en producción sin imprimir un valor secreto", () => {
    expect(() =>
      parseEnvironment({
        NODE_ENV: "production",
        GEMINI_API_KEY: ""
      })
    ).toThrow("GEMINI_API_KEY: es obligatoria en producción");
  });

  it("usa gemini-3.5-flash-lite como modelo predeterminado", () => {
    expect(parseEnvironment({ NODE_ENV: "test" }).GEMINI_MEAL_MODEL).toBe(
      "gemini-3.5-flash-lite"
    );
  });

  it("separa el modelo de Consultas del configurado para comidas", () => {
    const config = parseEnvironment({ NODE_ENV: "test", GEMINI_MODEL: "gemini-2.5-flash-lite" });
    expect(config.GEMINI_CONSULTATION_MODEL).toBe("gemini-3.5-flash-lite");
    expect(config.GEMINI_MEAL_MODEL).toBe("gemini-3.5-flash-lite");
    const custom = parseEnvironment({ NODE_ENV: "test", GEMINI_MEAL_MODEL: "photo-test" });
    expect(custom.GEMINI_MEAL_MODEL).toBe("photo-test");
    expect(custom.GEMINI_CONSULTATION_MODEL).toBe("gemini-3.5-flash-lite");
    expect(parseEnvironment({ NODE_ENV: "test", GEMINI_MODEL: "legacy-custom" }).GEMINI_MEAL_MODEL).toBe("gemini-3.5-flash-lite");
    expect(() => parseEnvironment({ NODE_ENV: "test", GEMINI_MEAL_MODEL: "invalid-image" })).toThrow();
    expect(() => parseEnvironment({ NODE_ENV: "test", GEMINI_CONSULTATION_MODEL: "invalid-image" })).toThrow();
  });

  it("rechaza por configuración los modelos dedicados a salida de imagen", () => {
    expect(() =>
      parseEnvironment({
        NODE_ENV: "test",
        GEMINI_MODEL: "gemini-ejemplo-image"
      })
    ).toThrow(/no un modelo \*-image/);
  });

  it("aplica la ruta predeterminada de la CA pública de PostgreSQL", () => {
    expect(parseEnvironment({ NODE_ENV: "test" }).DB_SSL_CA_PATH).toBe(
      "certs/supabase-ca.crt"
    );
  });

  it("rechaza una ruta de CA vacía", () => {
    expect(() =>
      parseEnvironment({
        NODE_ENV: "test",
        DB_SSL_CA_PATH: " "
      })
    ).toThrow("DB_SSL_CA_PATH");
  });
});
