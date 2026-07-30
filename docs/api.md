# API REST

Base local: `http://localhost:3000`. JSON salvo los dos endpoints multipart. Los errores tienen:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Revisá los datos enviados"
  }
}
```

Los endpoints privados requieren:

```http
Authorization: Bearer <accessToken>
```

## Autenticación

| Método | Ruta | Uso |
|---|---|---|
| POST | `/api/auth/register` | Crea usuario, perfil, meta inicial y sesión |
| POST | `/api/auth/login` | Valida bcrypt y crea sesión |
| POST | `/api/auth/refresh` | Verifica y rota refresh token |
| POST | `/api/auth/logout` | Revoca la sesión actual |

Registro:

```json
{
  "name": "Ada",
  "email": "ada@example.com",
  "password": "ClaveSegura2026",
  "timezone": "America/Argentina/Buenos_Aires",
  "deviceName": "Pixel"
}
```

La respuesta incluye access/refresh token, sus vencimientos y el usuario. Un refresh token usado deja de ser válido después de la rotación.

## Usuario y objetivo

| Método | Ruta |
|---|---|
| GET / PUT | `/api/user/profile` |
| PUT | `/api/user/exercise-profile` |
| GET | `/api/user/goal/recommendation?goalType=definition` |
| PUT | `/api/user/goal` |
| POST | `/api/user/weight` |
| GET | `/api/user/weight-history?limit=100&offset=0` |

`goalType` sólo admite `definition`, `maintain_weight` o `gradual_loss`. El cambio exige `"confirmed": true`.

Meta recomendada:

```json
{
  "goalType": "definition",
  "confirmed": true,
  "useRecommendation": true
}
```

Meta manual:

```json
{
  "goalType": "definition",
  "confirmed": true,
  "useRecommendation": false,
  "calories": 2200,
  "proteinGrams": 180,
  "carbohydrateGrams": 210,
  "fatGrams": 70
}
```

## Panel y comidas

| Método | Ruta | Resultado |
|---|---|---|
| GET | `/api/dashboard?date=AAAA-MM-DD` | Consumo, objetivo, restante, racha y comidas |
| POST | `/api/meals/analyze` | Crea borrador desde foto nueva |
| GET / PUT / DELETE | `/api/meals/drafts/:id` | Revisión o descarte |
| POST | `/api/meals/drafts/:id/confirm` | Convierte borrador en comida |
| GET | `/api/meals` | Historial paginado y filtrable |
| GET / PUT / DELETE | `/api/meals/:id` | Detalle, edición o eliminación |

Análisis es `multipart/form-data`:

- `image`: JPEG, PNG o WebP dentro del límite configurado;
- `contextText`: opcional, máximo 2000 caracteres;
- `mealType`: `breakfast`, `lunch`, `snack`, `dinner` u `other`.

Un borrador devuelve alimentos, macros, confianza, preguntas y advertencias. No modifica el panel hasta:

```http
POST /api/meals/drafts/:id/confirm
Content-Type: application/json

{
  "mealType": "lunch",
  "consumedAt": "2026-07-30T13:15:00-03:00"
}
```

La edición de una comida recibe nombre, tipo, fecha ISO con offset y la lista completa de alimentos. Los totales se calculan en el backend.

## Consultas

| Método | Ruta | Uso |
|---|---|---|
| POST | `/api/consultations` | Texto |
| POST | `/api/consultations/image` | Foto nueva y texto |
| GET | `/api/consultations` | Conversaciones |
| GET | `/api/consultations?threadId=<uuid>` | Mensajes de una conversación |

Texto:

```json
{
  "threadId": null,
  "message": "¿Qué podría cenar con los macros que me quedan?"
}
```

La respuesta incluye siempre `mode: "consultation"` y el aviso de que no se agrega al diario.

## Informes

| Método | Ruta |
|---|---|
| GET | `/api/reports/daily?date=AAAA-MM-DD` |
| GET | `/api/reports/weekly?endDate=AAAA-MM-DD` |
| GET | `/api/reports/monthly?month=AAAA-MM` |
| GET | `/api/streak` |

Los informes de rango incluyen promedios, estados por día, cumplimiento, peso y comidas frecuentes. El mensual agrega la racha más larga.

## Códigos relevantes

- `400 VALIDATION_ERROR`: cuerpo o consulta inválidos.
- `401 UNAUTHORIZED`: token ausente, vencido, incorrecto o sesión revocada.
- `404`: recurso inexistente o perteneciente a otro usuario.
- `413 IMAGE_TOO_LARGE`.
- `415 UNSUPPORTED_IMAGE`.
- `422 PROFILE_INCOMPLETE` o `EMPTY_DRAFT`.
- `502 INVALID_AI_RESPONSE`, `INCONSISTENT_AI_TOTALS`, `MEAL_ANALYSIS_FAILED`.
- `503 AI_NOT_CONFIGURED`.
