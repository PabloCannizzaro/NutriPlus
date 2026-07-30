import path from "node:path";
import { describe, expect, it } from "vitest";
import { databaseConnectionString, postgresSslConfiguration } from "./pool.js";

describe("configuración TLS de PostgreSQL", () => {
  it("evita que sslmode de DATABASE_URL sobrescriba la CA sin mutar la variable original", () => {
    const original =
      "postgresql://usuario:clave@example.invalid:5432/base?sslmode=require&application_name=nutri";
    const sanitized = databaseConnectionString(original);

    expect(original).toContain("sslmode=require");
    expect(sanitized).not.toContain("sslmode");
    expect(sanitized).toContain("application_name=nutri");
  });

  it("mantiene ssl:false en desarrollo cuando DB_SSL=false", () => {
    expect(
      postgresSslConfiguration({
        NODE_ENV: "development",
        DB_SSL: false,
        DB_SSL_CA_PATH: "certs/archivo-inexistente.crt"
      })
    ).toBe(false);
  });

  it("carga la CA pública y conserva la validación estricta", () => {
    const ssl = postgresSslConfiguration({
      NODE_ENV: "development",
      DB_SSL: true,
      DB_SSL_CA_PATH: "certs/supabase-ca.crt"
    });

    expect(ssl).not.toBe(false);
    expect(ssl && ssl.rejectUnauthorized).toBe(true);
    expect(ssl && ssl.ca).toContain("-----BEGIN CERTIFICATE-----");
    expect(ssl && ssl.ca).not.toContain("PRIVATE KEY");
  });

  it("falla claramente en producción si la CA no existe y no expone secretos", () => {
    const databaseUrl = "postgresql://usuario:secreto@example.invalid/base";

    expect(() =>
      postgresSslConfiguration(
        {
          NODE_ENV: "production",
          DB_SSL: true,
          DB_SSL_CA_PATH: "certs/ca-ausente.crt"
        },
        path.resolve(process.cwd(), "directorio-que-no-existe")
      )
    ).toThrow(
      "No se pudo cargar el certificado CA de PostgreSQL configurado en DB_SSL_CA_PATH"
    );

    try {
      postgresSslConfiguration(
        {
          NODE_ENV: "production",
          DB_SSL: true,
          DB_SSL_CA_PATH: "certs/ca-ausente.crt"
        },
        path.resolve(process.cwd(), "directorio-que-no-existe")
      );
    } catch (error) {
      expect(String(error)).not.toContain(databaseUrl);
      expect(String(error)).not.toContain("secreto");
    }
  });
});
