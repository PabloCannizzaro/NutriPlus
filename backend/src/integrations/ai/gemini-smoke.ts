import { env } from "../../config/env.js";
import { GeminiNutritionAi } from "./gemini-nutrition-ai.js";

if (!env.RUN_GEMINI_SMOKE_TEST) {
  console.info(
    "Smoke test de Gemini omitido. Definí RUN_GEMINI_SMOKE_TEST=true para autorizar una única llamada real."
  );
} else {
  if (!env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY es obligatoria para ejecutar el smoke test");
  }

  // PNG 1x1 generado localmente: no contiene datos privados.
  const image = Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cff000000401010899c2c70000000049454e44ae426082",
    "hex"
  );
  const ai = new GeminiNutritionAi({ maxAttempts: 1 });
  const analysis = await ai.analyzeMeal(
    image,
    "image/png",
    "Prueba técnica: 100 g de banana. Priorizá los gramos exactos indicados.",
    {
      userId: "smoke-test-local",
      goal: "maintenance",
      heightCm: null,
      weightKg: null,
      activityLevel: "unknown",
      primaryExercise: null,
      strengthTraining: false,
      daysPerWeek: 0
    }
  );

  console.info(
    JSON.stringify({
      event: "gemini_smoke_test",
      outcome: "success",
      model: env.GEMINI_MODEL,
      foodsDetected: analysis.foods.length
    })
  );
}
