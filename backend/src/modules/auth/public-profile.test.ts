import { expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import { authRouter } from "./auth.routes.js";
import { findUserByEmail } from "./auth.repository.js";

const fixture = vi.hoisted(() => ({
  id: "00000000-0000-4000-8000-000000000001",
  email: "qa-nutri-7e7f871f@example.invalid",
  name: "QA Nutri 7E7F871F",
  status: "active" as const,
  passwordHash: "synthetic"
}));

vi.mock("../../middleware/auth.js", () => ({ authenticate: vi.fn() }));
vi.mock("../../config/env.js", () => ({ env: {} }));
vi.mock("bcryptjs", () => ({ default: { hash: async () => "synthetic", compare: async () => true } }));
vi.mock("./auth.repository.js", () => ({
  findUserByEmail: vi.fn(), createUser: async () => fixture, createSession: vi.fn(), revokeSession: vi.fn(),
  findUserById: async () => fixture, rotateSession: async () => true,
  findSession: async () => ({ id: "session", expires_at: new Date(Date.now() + 60000), refresh_jti: "qa" })
}));
vi.mock("./token.service.js", () => ({
  issueTokenPair: () => ({ accessToken: "mock-access", refreshToken: "mock-refresh" }), hashRefreshToken: vi.fn(),
  verifyRefreshToken: () => ({ jti: "qa", sub: fixture.id, sessionId: "session" }),
  safeTokenHashEquals: () => true
}));
const app = express().use(express.json()).use(authRouter);
const input = { email: fixture.email, name: fixture.name, timezone: "UTC", password: "Synthetic123" };

const expectedResponse = {
  accessToken: "mock-access",
  refreshToken: "mock-refresh",
  user: { id: fixture.id, email: fixture.email, name: fixture.name }
};

it("registro devuelve solo el perfil público", async () => {
  vi.mocked(findUserByEmail).mockResolvedValueOnce(null);
  const result = await request(app).post("/register").send(input).expect(201);
  expect(result.body).toStrictEqual(expectedResponse);
});

it("login devuelve solo el perfil público", async () => {
  vi.mocked(findUserByEmail).mockResolvedValueOnce(fixture);
  const result = await request(app).post("/login").send(input).expect(200);
  expect(result.body).toStrictEqual(expectedResponse);
});

it("renovación devuelve solo el perfil público", async () => {
  const result = await request(app).post("/refresh").send({ refreshToken: "synthetic".repeat(3) }).expect(200);
  expect(result.body).toStrictEqual(expectedResponse);
});
