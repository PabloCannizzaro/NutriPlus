export const mealAnalysisJsonSchema = {
  type: "object",
  additionalProperties: false,
  propertyOrdering: [
    "mealName",
    "foods",
    "totals",
    "needsClarification",
    "questions",
    "warnings"
  ],
  required: [
    "mealName",
    "foods",
    "totals",
    "needsClarification",
    "questions",
    "warnings"
  ],
  properties: {
    mealName: {
      type: "string",
      description: "Nombre breve de la comida en español."
    },
    foods: {
      type: "array",
      minItems: 1,
      description: "Alimentos visibles, sin inventar ingredientes no observables.",
      items: {
        type: "object",
        additionalProperties: false,
        propertyOrdering: [
          "name",
          "estimatedGrams",
          "calories",
          "proteinGrams",
          "carbohydrateGrams",
          "fatGrams",
          "cookingMethod",
          "confidence"
        ],
        required: [
          "name",
          "estimatedGrams",
          "calories",
          "proteinGrams",
          "carbohydrateGrams",
          "fatGrams",
          "cookingMethod",
          "confidence"
        ],
        properties: {
          name: { type: "string", description: "Nombre del alimento." },
          estimatedGrams: {
            type: "number",
            minimum: 0,
            maximum: 20_000,
            description: "Peso estimado en gramos."
          },
          calories: {
            type: "number",
            minimum: 0,
            maximum: 100_000,
            description: "Kilocalorías estimadas."
          },
          proteinGrams: {
            type: "number",
            minimum: 0,
            maximum: 10_000,
            description: "Proteínas estimadas en gramos."
          },
          carbohydrateGrams: {
            type: "number",
            minimum: 0,
            maximum: 10_000,
            description: "Carbohidratos estimados en gramos."
          },
          fatGrams: {
            type: "number",
            minimum: 0,
            maximum: 10_000,
            description: "Grasas estimadas en gramos."
          },
          cookingMethod: {
            type: "string",
            description: "Método de cocción observado o estimado."
          },
          confidence: {
            type: "number",
            minimum: 0,
            maximum: 1,
            description: "Confianza entre 0 y 1."
          }
        }
      }
    },
    totals: {
      type: "object",
      additionalProperties: false,
      required: ["calories", "proteinGrams", "carbohydrateGrams", "fatGrams"],
      properties: {
        calories: { type: "number", minimum: 0, maximum: 100_000 },
        proteinGrams: { type: "number", minimum: 0, maximum: 10_000 },
        carbohydrateGrams: { type: "number", minimum: 0, maximum: 10_000 },
        fatGrams: { type: "number", minimum: 0, maximum: 10_000 }
      }
    },
    needsClarification: {
      type: "boolean",
      description: "Verdadero si faltan datos relevantes para una estimación confiable."
    },
    questions: {
      type: "array",
      items: { type: "string" },
      description: "Preguntas breves para reducir incertidumbre."
    },
    warnings: {
      type: "array",
      items: { type: "string" },
      description: "Advertencias sobre supuestos o incertidumbre."
    }
  }
} as const;

export const mealWithCommentSchema = {
  ...mealAnalysisJsonSchema,
  propertyOrdering: [...mealAnalysisJsonSchema.propertyOrdering, "comment"],
  required: [...mealAnalysisJsonSchema.required, "comment"],
  properties: {
    ...mealAnalysisJsonSchema.properties,
    comment: { type: "string", description: "Comentario orientativo breve, sin cifras ni prescripciones." }
  }
} as const;
