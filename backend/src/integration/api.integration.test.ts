import crypto from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { QueryResultRow } from "pg";
import request from "supertest";
import { AppError } from "../shared/app-error.js";
import { createApp } from "../app.js";
import { execute, inTransaction, rows } from "../db/pool.js";
import { setNutritionAiForTests, type NutritionAi } from "../integrations/ai/nutrition-ai.js";

const runIntegration = process.env.RUN_DB_INTEGRATION === "true";
const suite = describe.runIf(runIntegration);
const app = createApp();
const unique = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
const password = "NutriTest2026";
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

let tokenA = "";
let tokenB = "";
let draftId = "";
let mealId = "";
let recommendation: {
  calories: number;
  proteinGrams: number;
  carbohydrateGrams: number;
  fatGrams: number;
};

const analysisMock = vi.fn(async () => ({
  mealName: "Lomo con fideos",
  foods: [
    {
      name: "Lomo",
      estimatedGrams: 180,
      calories: 360,
      proteinGrams: 48,
      carbohydrateGrams: 0,
      fatGrams: 18,
      cookingMethod: "Plancha",
      confidence: 0.9
    },
    {
      name: "Fideos",
      estimatedGrams: 120,
      calories: 200,
      proteinGrams: 7,
      carbohydrateGrams: 40,
      fatGrams: 1,
      cookingMethod: "Hervidos",
      confidence: 0.88
    }
  ],
  totals: {
    calories: 560,
    proteinGrams: 55,
    carbohydrateGrams: 40,
    fatGrams: 19
  },
  needsClarification: false,
  questions: [],
  warnings: ["La cantidad de aceite no puede verificarse con la imagen."]
}));
const consultationMock = vi.fn(async () => "Podés priorizar una fuente de proteína y vegetales.");

beforeAll(() => {
  setNutritionAiForTests({
    analyzeMeal: analysisMock,
    consult: consultationMock
  } satisfies NutritionAi);
});

suite("API REST con PostgreSQL y Gemini simulado", () => {
  it("tiene las migraciones y semillas PostgreSQL requeridas", async () => {
    const tables = await rows<QueryResultRow & { table_name: string }>(
      `SELECT table_name
         FROM information_schema.tables
        WHERE table_schema = 'public'
        ORDER BY table_name`
    );
    const expected = [
      "biometric_preferences",
      "compliance_rules",
      "consultation_messages",
      "consultation_threads",
      "daily_summaries",
      "daily_targets",
      "exercise_profiles",
      "goal_history",
      "image_cleanup",
      "meal_draft_items",
      "meal_drafts",
      "meal_images",
      "meal_items",
      "meals",
      "schema_migrations",
      "streaks",
      "target_revisions",
      "user_goals",
      "user_profiles",
      "user_sessions",
      "users",
      "weight_records",
      "workout_versions"
    ];
    expect(tables.map((row) => row.table_name)).toEqual(expected);

    const migrations = await rows<QueryResultRow & { version: string }>(
      "SELECT version FROM schema_migrations ORDER BY version"
    );
    expect(migrations.map((row) => row.version)).toEqual(
      expect.arrayContaining([
        "202607300001_initial_schema.sql",
        "202607300002_compliance_rules.sql",
        "202612180001_personalization.sql",
        "seed:supabase/seed.sql"
      ])
    );
    const rules = await rows<QueryResultRow & { count: number }>(
      "SELECT COUNT(*)::int AS count FROM compliance_rules"
    );
    expect(rules[0]?.count).toBe(3);
  });

  it("revierte una transacción fallida", async () => {
    const userId = crypto.randomUUID();
    await expect(
      inTransaction(async (client) => {
        await execute(
          "INSERT INTO users (id, email, password_hash) VALUES ($1, $2, $3)",
          [userId, `rollback-${unique}@example.com`, "not-a-real-password-hash"],
          client
        );
        throw new Error("rollback-intencional");
      })
    ).rejects.toThrow("rollback-intencional");

    const result = await rows<QueryResultRow & { count: number }>(
      "SELECT COUNT(*)::int AS count FROM users WHERE id = $1",
      [userId]
    );
    expect(result[0]?.count).toBe(0);
  });

  it("registra, inicia sesión y rota el refresh token", async () => {
    const register = await request(app).post("/api/auth/register").send({
      name: "Usuario Integración A",
      email: `a-${unique}@example.com`,
      password,
      timezone: "America/Argentina/Buenos_Aires",
      deviceName: "Vitest"
    });
    expect(register.status).toBe(201);
    expect(register.body.accessToken).toEqual(expect.any(String));

    const login = await request(app).post("/api/auth/login").send({
      email: `a-${unique}@example.com`,
      password,
      deviceName: "Vitest login"
    });
    expect(login.status).toBe(200);

    const refresh = await request(app).post("/api/auth/refresh").send({
      refreshToken: login.body.refreshToken
    });
    expect(refresh.status).toBe(200);
    expect(refresh.body.refreshToken).not.toBe(login.body.refreshToken);
    tokenA = refresh.body.accessToken;

    const second = await request(app).post("/api/auth/register").send({
      name: "Usuario Integración B",
      email: `b-${unique}@example.com`,
      password,
      timezone: "America/Argentina/Buenos_Aires",
      deviceName: "Vitest"
    });
    expect(second.status).toBe(201);
    tokenB = second.body.accessToken;
  });

  it("actualiza perfil, ejercicio y calcula/cambia el objetivo confirmado", async () => {
    const profile = await request(app)
      .put("/api/user/profile")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        name: "Usuario Integración A",
        email: `a-${unique}@example.com`,
        birthDate: "1992-04-12",
        biologicalSex: "male",
        heightCm: 179,
        currentWeightKg: 90,
        targetWeightKg: 82,
        activityLevel: "moderate",
        timezone: "America/Argentina/Buenos_Aires"
      });
    expect(profile.status).toBe(200);
    expect(profile.body.heightCm).toBe(179);

    const exercise = await request(app)
      .put("/api/user/exercise-profile")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        exercises: true,
        primaryExercise: "Gimnasio",
        strengthTraining: true,
        daysPerWeek: 3,
        sessionMinutes: 60
      });
    expect(exercise.status).toBe(200);
    expect(exercise.body.exercise.daysPerWeek).toBe(3);

    const preview = await request(app)
      .get("/api/user/goal/recommendation?goalType=definition")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(preview.status).toBe(200);
    expect(preview.body.maintenanceCalories).toBeGreaterThan(preview.body.calories);
    recommendation = preview.body;

    const unconfirmed = await request(app)
      .put("/api/user/goal")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ goalType: "definition", confirmed: false, useRecommendation: true });
    expect(unconfirmed.status).toBe(400);

    const changed = await request(app)
      .put("/api/user/goal")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ goalType: "definition", confirmed: true, useRecommendation: true });
    expect(changed.status).toBe(200);
    expect(changed.body.profile.goal.visibleName).toBe("Definición");
  });

  it("agrega peso sin sobrescribir el historial", async () => {
    for (const [weightKg, recordedAt] of [
      [90, "2026-07-01T12:00:00-03:00"],
      [88.5, "2026-07-20T12:00:00-03:00"]
    ] as const) {
      const response = await request(app)
        .post("/api/user/weight")
        .set("Authorization", `Bearer ${tokenA}`)
        .send({ weightKg, recordedAt });
      expect(response.status).toBe(201);
    }
    const history = await request(app)
      .get("/api/user/weight-history")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(history.status).toBe(200);
    expect(history.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ weightKg: 90 }),
        expect.objectContaining({ weightKg: 88.5 })
      ])
    );
  });

  it("crea un borrador sin modificar macros y aísla los datos entre usuarios", async () => {
    const before = await request(app)
      .get("/api/dashboard")
      .set("Authorization", `Bearer ${tokenA}`);

    const analyzed = await request(app)
      .post("/api/meals/analyze")
      .set("Authorization", `Bearer ${tokenA}`)
      .field("contextText", "180 g de lomo, sin aceite")
      .field("mealType", "lunch")
      .attach("image", jpeg, { filename: "meal.jpg", contentType: "image/jpeg" });
    expect(analyzed.status).toBe(201);
    expect(analyzed.body.items).toHaveLength(2);
    draftId = analyzed.body.id;
    expect(analysisMock).toHaveBeenCalledTimes(1);
    expect(analysisMock).toHaveBeenCalledWith(expect.any(Buffer),"image/jpeg","180 g de lomo, sin aceite",{
      goal:"definition", remaining:before.body.remaining
    });
    expect(analyzed.body.warnings).toContain("La cantidad de aceite no puede verificarse con la imagen.");
    const kcal = Math.round(Math.max(0, before.body.remaining.calories - 560));
    expect(analyzed.body.warnings.at(-1)).toContain(kcal + " kcal");

    const after = await request(app)
      .get("/api/dashboard")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(after.body.consumed).toEqual(before.body.consumed);

    const otherUser = await request(app)
      .get(`/api/meals/drafts/${draftId}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(otherUser.status).toBe(404);
  });

  it("edita y confirma el borrador, luego recalcula los totales", async () => {
    const updated = await request(app)
      .put(`/api/meals/drafts/${draftId}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        mealName: "Almuerzo editado",
        mealType: "lunch",
        items: [
          {
            name: "Plato completo",
            grams: 300,
            calories: 600,
            proteinGrams: 60,
            carbohydrateGrams: 45,
            fatGrams: 20,
            cookingMethod: "Plancha"
          }
        ]
      });
    expect(updated.status).toBe(200);
    expect(updated.body.totals.calories).toBe(600);

    const confirmed = await request(app)
      .post(`/api/meals/drafts/${draftId}/confirm`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ mealType: "lunch", consumedAt: new Date().toISOString() });
    expect(confirmed.status).toBe(201);
    mealId = confirmed.body.id;

    const dashboard = await request(app)
      .get("/api/dashboard")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(dashboard.body.consumed.calories).toBeGreaterThanOrEqual(600);
  });

  it("descarta otro borrador sin registrar una comida", async () => {
    const day = await request(app).get("/api/dashboard").set("Authorization", "Bearer " + tokenA);
    const analyzed = await request(app)
      .post("/api/meals/analyze")
      .set("Authorization", `Bearer ${tokenA}`)
      .field("contextText", "")
      .field("mealType", "other")
      .attach("image", jpeg, { filename: "discard.jpg", contentType: "image/jpeg" });
    expect(analyzed.status).toBe(201);

    expect(analysisMock).toHaveBeenCalledWith(expect.any(Buffer), "image/jpeg", expect.any(String),
      {goal:"definition",remaining:day.body.remaining});
    const discarded = await request(app)
      .delete(`/api/meals/drafts/${analyzed.body.id}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(discarded.status).toBe(204);

    const missing = await request(app)
      .get(`/api/meals/drafts/${analyzed.body.id}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(missing.status).toBe(404);
  });

  it("las consultas no modifican calorías ni macronutrientes", async () => {
    const before = await request(app)
      .get("/api/dashboard")
      .set("Authorization", `Bearer ${tokenA}`);
    const response = await request(app)
      .post("/api/consultations")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ message: "¿Qué podría cenar con los macros restantes?" });
    expect(response.status).toBe(201);
    expect(response.body.mode).toBe("consultation");
    expect(consultationMock).toHaveBeenCalledTimes(1);

    const after = await request(app)
      .get("/api/dashboard")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(after.body.consumed).toEqual(before.body.consumed);
  });

  it("no deja mensajes sueltos y recupera un reintento sin duplicar el turno", async () => {
    const input = {requestId:crypto.randomUUID(),message:"QA-" + crypto.randomUUID()};
    const send = () => request(app).post("/api/consultations")
      .set("Authorization", "Bearer " + tokenA).send(input);
    consultationMock.mockRejectedValueOnce(new AppError(503,"AI_MODEL_UNAVAILABLE","QA"));
    await send().expect(503);
    expect(await rows("SELECT id FROM consultation_threads WHERE title=$1",[input.message])).toHaveLength(0);
    const first = await send().expect(201);
    const replay = await send().expect(201);
    expect(replay.body).toEqual(first.body);
    expect(consultationMock).toHaveBeenCalledTimes(2);
    const history = await request(app).get("/api/consultations")
      .query({threadId:first.body.threadId}).set("Authorization","Bearer " + tokenA).expect(200);
    expect(history.body.messages.map((m:{role:string})=>m.role)).toEqual(["user","assistant"]);
    expect(await rows("SELECT id FROM consultation_threads WHERE title=$1",[input.message])).toHaveLength(1);
  });

  it("acepta consultas con imagen sin modificar calorías ni macronutrientes", async () => {
    const before = await request(app)
      .get("/api/dashboard")
      .set("Authorization", `Bearer ${tokenA}`);
    const response = await request(app)
      .post("/api/consultations/image")
      .set("Authorization", `Bearer ${tokenA}`)
      .field("message", "¿Qué observás en esta comida?")
      .attach("image", jpeg, { filename: "consultation.jpg", contentType: "image/jpeg" });

    expect(response.status).toBe(201);
    expect(response.body.userMessage.hadImage).toBe(true);
    expect(consultationMock).toHaveBeenCalledTimes(1);

    const imageArgument = consultationMock.mock.calls[0]?.[1];
    expect(imageArgument).toMatchObject({ mimeType: "image/jpeg" });

    const after = await request(app)
      .get("/api/dashboard")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(after.body.consumed).toEqual(before.body.consumed);
  });

  it("edita fecha/valores, registra el día sin evaluar cumplimiento y protege el detalle entre usuarios", async () => {
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1_000).toISOString();
    const updated = await request(app)
      .put(`/api/meals/${mealId}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        mealName: "Día completo",
        mealType: "dinner",
        consumedAt: yesterday,
        items: [
          {
            name: "Total diario",
            grams: 500,
            calories: recommendation.calories,
            proteinGrams: recommendation.proteinGrams,
            carbohydrateGrams: recommendation.carbohydrateGrams,
            fatGrams: recommendation.fatGrams,
            cookingMethod: "Variado"
          }
        ]
      });
    expect(updated.status).toBe(200);
    expect(updated.body.totals.calories).toBe(recommendation.calories);

    const weekly = await request(app)
      .get("/api/reports/weekly")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(weekly.status).toBe(200);
    expect(weekly.body.recordedDays).toBeGreaterThanOrEqual(1);

    const streak = await request(app)
      .get("/api/streak")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(streak.status).toBe(200);
    expect(streak.body).toMatchObject({ current: 0, best: 0, calendar: [] });

    const page = await request(app).get("/api/meals/timeline?limit=1&image=without").set("Authorization","Bearer "+tokenA);
    expect(page.status).toBe(200);
    expect(page.body.meals[0]?.id).toBe(mealId);
    const isolated = await request(app)
      .get(`/api/meals/${mealId}`)
      .set("Authorization", `Bearer ${tokenB}`);
    expect(isolated.status).toBe(404);
  });

  it("elimina la comida y recalcula los informes", async () => {
    const deleted = await request(app)
      .delete(`/api/meals/${mealId}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(deleted.status).toBe(204);

    const missing = await request(app)
      .get(`/api/meals/${mealId}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(missing.status).toBe(404);

    const weekly = await request(app)
      .get("/api/reports/weekly")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(weekly.status).toBe(200);
    expect(weekly.body.days.some((day: { mealCount: number }) => day.mealCount > 0)).toBe(false);
  });

  it("versiona una rutina, evita duplicados y aísla las cuentas",async()=>{
    const auth="Bearer "+tokenA;
    const dashboard=await request(app).get("/api/dashboard").set("Authorization",auth);
    const date=dashboard.body.date;
    const plan={date,revision:0,requestId:crypto.randomUUID(),activities:[]};
    const save=()=>request(app).put("/api/workouts/plan").set("Authorization",auth).send(plan);
    const first=await save();
    expect(first.status).toBe(200);
    expect(first.body.week.revision).toBeGreaterThan(0);
    expect((await save()).body.week.revision).toBe(first.body.week.revision);
    const other=await request(app).get("/api/workouts/day").query({date}).set("Authorization","Bearer "+tokenB);
    expect(other.body.configured).toBe(false);
    const stale=await request(app).put("/api/workouts/plan").set("Authorization",auth)
      .send({...plan,requestId:crypto.randomUUID()});
    expect(stale.status).toBe(409);
  });
});
