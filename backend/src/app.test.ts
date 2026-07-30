import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "./app.js";

describe("API shell", () => {
  it("expone un health check", async () => {
    const response = await request(createApp()).get("/health");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok", service: "m-team-nutri-backend" });
  });

  it("protege endpoints privados", async () => {
    const response = await request(createApp()).get("/api/user/profile");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("valida los datos antes de acceder a la base", async () => {
    const response = await request(createApp()).post("/api/auth/register").send({
      email: "incorrecto",
      password: "short"
    });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});

