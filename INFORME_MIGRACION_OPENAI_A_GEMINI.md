# Informe de migración de OpenAI a Google Gemini — M-Team Nutri

Fecha: 30 de julio de 2026  
Repositorio: `C:\Users\Usuario\Desktop\REPO\Nutri`

## 1. Resultado

La integración activa de IA fue migrada a Google Gemini mediante el SDK oficial
`@google/genai` 2.15.0. Se conservaron la arquitectura general, los contratos
REST, el esquema de datos, PostgreSQL/Supabase y la aplicación Android.

Estado verificado:

- backend TypeScript estricto: compila;
- pruebas rápidas: 31/31 ejecutadas, 12 de PostgreSQL omitidas por el guard;
- suite completa con PostgreSQL 15.18: 43/43;
- migraciones y semilla: aplicadas y luego verificadas como idempotentes;
- `npm audit --omit=dev --audit-level=high`: 0 vulnerabilidades;
- Android: unit tests, lint y `assembleDebug` exitosos;
- APK: generada;
- llamada real a Gemini: **no ejecutada**, porque no había una clave ni
  autorización de consumo;
- Render: **no desplegado**, porque no se realizó una operación externa ni
  existe una URL pública confirmada en esta tarea.

## 2. Diagnóstico inicial

La integración anterior estaba concentrada en
`backend/src/integrations/openai/nutrition-ai.ts`:

- `NutritionAi` era una interfaz reutilizable;
- `OpenAiNutritionAi` dependía directamente del SDK `openai`;
- análisis y consulta compartían ese archivo;
- el análisis utilizaba salida estructurada y luego el esquema Zod
  `mealAnalysisSchema`;
- existía un máximo aparente de dos intentos;
- comidas y consultas obtenían la implementación mediante `getNutritionAi`;
- las pruebas sustituían el proveedor con `setNutritionAiForTests`.

Consumidores inspeccionados:

- `POST /api/meals/analyze`;
- `POST /api/consultations`;
- `POST /api/consultations/image`;
- `meals.service.ts`;
- `consultations.service.ts`;
- esquema Zod, carga multipart, detección por firma y almacenamiento temporal;
- configuración, `.env.example`, `render.yaml`, CI, README y documentación.

Riesgos encontrados y cubiertos: ausencia de clave, modelo incorrecto,
respuesta vacía/bloqueada/inválida, MIME no permitido, timeout, 429, 5xx,
reintentos internos del SDK, filtrado de información sensible y duplicación de
efectos al reintentar.

## 3. Archivos modificados

### Nuevos

- `backend/src/integrations/ai/nutrition-ai.ts`
- `backend/src/integrations/ai/gemini-nutrition-ai.ts`
- `backend/src/integrations/ai/nutrition-ai.schemas.ts`
- `backend/src/integrations/ai/nutrition-ai.prompts.ts`
- `backend/src/integrations/ai/nutrition-ai.errors.ts`
- `backend/src/integrations/ai/gemini-nutrition-ai.test.ts`
- `backend/src/integrations/ai/gemini-smoke.ts`
- `backend/src/config/env.test.ts`
- `INFORME_MIGRACION_OPENAI_A_GEMINI.md`

### Actualizados

- `backend/package.json`
- `backend/package-lock.json`
- `backend/src/config/env.ts`
- `backend/src/modules/meals/meals.service.ts`
- `backend/src/modules/consultations/consultations.service.ts`
- `backend/src/modules/meals/meal-analysis.schema.test.ts`
- `backend/src/integration/api.integration.test.ts`
- `.env.example`
- `render.yaml`
- `.github/workflows/ci.yml`
- `README.md`
- `docs/architecture.md`
- `docs/security.md`
- `docs/testing.md`
- `scripts/verify-deployment.ps1`
- `scripts/verify-deployment.sh`
- `INFORME_ESTADO_M_TEAM_NUTRI.md`
- `INFORME_MIGRACION_POSTGRES_RENDER_SUPABASE.md`

### Eliminado

- `backend/src/integrations/openai/nutrition-ai.ts`

También se retiraron tres artefactos compilados obsoletos de la carpeta
ignorada `backend/dist/integrations/openai`. `dist` se reconstruyó y ya no
contiene esos artefactos.

No se modificó ningún archivo de `android-app`, `supabase`, migraciones, semillas
ni contratos de rutas/esquemas públicos.

## 4. Dependencias y variables

Dependencia agregada y fijada según la estrategia del proyecto:

```text
@google/genai 2.15.0
```

Dependencia eliminada después de que la implementación nueva compiló y pasó sus
pruebas:

```text
openai 7.1.0
```

No existen archivos `LICENSE` o `NOTICE` propios del proyecto que requirieran
actualización.

Renombres:

| Anterior | Actual |
|---|---|
| `OPENAI_API_KEY` | `GEMINI_API_KEY` |
| `OPENAI_MODEL` | `GEMINI_MODEL` |
| `OPENAI_TIMEOUT_MS` | `GEMINI_TIMEOUT_MS` |

Valores de plantilla:

```dotenv
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash-lite
GEMINI_TIMEOUT_MS=45000
RUN_GEMINI_SMOKE_TEST=false
```

`env.ts` es la única fuente activa del valor predeterminado del modelo. Rechaza
modelos cuyo nombre termina en `-image`, limita el timeout a 1.000–120.000 ms y
exige la clave cuando `NODE_ENV=production`. En test/desarrollo permite iniciar
sin clave; el primer uso de IA devuelve `AI_NOT_CONFIGURED` con HTTP 503.

## 5. Abstracción e implementación multimodal

El resto del backend depende exclusivamente de `NutritionAi`.
`GeminiNutritionAi` encapsula `@google/genai` y admite inyección de gateway,
espera, reloj y logger para pruebas.

Cada solicitud de análisis envía:

1. instrucción de sistema;
2. contexto nutricional mínimo;
3. aclaración escrita;
4. imagen inline base64;
5. configuración de salida JSON Schema.

El texto está antes de la imagen. Se aceptan únicamente `image/jpeg`,
`image/png` e `image/webp`. La capa de almacenamiento conserva la validación
previa de tamaño y firma; el adaptador vuelve a validar el MIME antes de llamar
al proveedor. La compresión y reducción JPEG existente permanece en
`ImageCompressor` de Android sin cambios. No se crea una URL pública.

No se envían `userId`, correo, tokens, contraseña ni identificadores de sesión.
La consulta incluye sólo objetivo, altura/peso, actividad/entrenamiento, macros
restantes y la pregunta.

## 6. Salida estructurada y validación

El análisis usa simultáneamente:

```text
responseMimeType: application/json
responseJsonSchema: mealAnalysisJsonSchema
```

El JSON Schema explícito equivale al contrato existente y rechaza propiedades
adicionales. Después de la respuesta:

1. se detecta bloqueo;
2. se exige texto no vacío;
3. se ejecuta `JSON.parse`;
4. se valida nuevamente con el Zod estricto existente;
5. se verifican rangos no negativos y `confidence` entre 0 y 1;
6. se comprueba que los totales coincidan razonablemente con los alimentos;
7. sólo entonces el servicio puede crear un borrador.

La consulta conserva texto natural y el mismo formato HTTP que Android.

## 7. Prompts, privacidad y logs

Los prompts quedaron separados por operación. El prompt de análisis:

- aclara que una foto sólo permite estimaciones;
- prioriza texto y gramos exactos informados;
- prohíbe inventar marcas, ingredientes ocultos o cantidades;
- exige advertir sobre aceite, salsas y rellenos no verificables;
- exige preguntas breves cuando falte información crítica;
- prohíbe diagnósticos y déficits extremos;
- exige el esquema estructurado y coherencia de totales.

El prompt de consulta deja explícito que la respuesta no modifica macros ni
registra una comida consumida.

Los logs contienen solamente operación, proveedor, modelo, intento, cantidad
máxima de intentos, latencia, resultado, categoría/código HTTP del proveedor y
conteos de tokens disponibles. Las pruebas verifican que no aparezcan clave,
prompt, respuesta ni base64. Los mensajes completos del SDK no se devuelven por
HTTP.

## 8. Errores y reintentos

| Caso | Código estable | HTTP | Reintento |
|---|---|---:|---|
| Clave ausente | `AI_NOT_CONFIGURED` | 503 | No |
| Autenticación rechazada | `AI_AUTHENTICATION_FAILED` | 503 | No |
| Modelo no disponible | `AI_MODEL_UNAVAILABLE` | 503 | No |
| Rate limit | `AI_RATE_LIMITED` | 503 | Una vez |
| Timeout | `AI_TIMEOUT` | 504 | Una vez |
| Red temporal | `AI_NETWORK_ERROR` | 503 | Una vez |
| Respuesta vacía | `AI_RESPONSE_EMPTY` | 502 | Una vez |
| Respuesta bloqueada | `AI_RESPONSE_BLOCKED` | 422 | No |
| JSON/Zod inválido | `INVALID_AI_RESPONSE` | 502 | Una vez |
| Totales incoherentes | `INCONSISTENT_AI_TOTALS` | 502 | Una vez |
| Solicitud rechazada | `AI_REQUEST_REJECTED` | 502 | No |
| Error interno del proveedor | `AI_PROVIDER_ERROR` | 502 | Sólo si es 5xx |
| MIME no permitido | `UNSUPPORTED_IMAGE_TYPE`/`UNSUPPORTED_IMAGE` | 415 | No |

El SDK oficial tiene reintentos propios configurables. Se fijó
`retryOptions.attempts=1`, es decir, sin reintento interno. La aplicación
permite como máximo dos solicitudes totales y aplica una espera de 500 ms antes
del segundo intento.

El reintento ocurre dentro del adaptador: el borrador se guarda sólo tras una
respuesta válida y el mensaje de asistente sólo tras finalizar la consulta. No
se duplican borradores ni mensajes por ese segundo intento.

## 9. Pruebas

La base previa tenía 25 pruebas. Se agregaron 18:

- 14 del adaptador Gemini;
- 3 de configuración;
- 1 integración del endpoint de consulta con imagen.

Total final: **43 pruebas**.

Cobertura nueva:

- clave ausente y validación en producción;
- modelo predeterminado/configurable y rechazo de `*-image`;
- texto antes de imagen, MIME y datos inline;
- JSON Schema y respuesta válida;
- respuesta vacía, bloqueada, JSON inválido y Zod inválido;
- valores negativos y totales inconsistentes;
- timeout, 429, 404, 401 y 5xx;
- un solo reintento y reintentos internos desactivados;
- consulta de texto y de imagen;
- logs y errores sin secretos/contenido/base64.

La suite PostgreSQL volvió a verificar borradores, descarte, confirmación,
totales, consulta sin modificar macros, informes, rachas y aislamiento.

## 10. Resultado exacto de comandos

### Backend

| Comando | Resultado final |
|---|---|
| `npm ci` | exit 0; 247 paquetes instalados, 248 auditados, 0 vulnerabilidades. Advertencia no bloqueante de dependencia transitiva `node-domexception`. |
| `npm run typecheck` | exit 0; `tsc --noEmit` sin errores. Repetido después de los últimos ajustes con el mismo resultado. |
| `npm run build` | exit 0; compilación ESM/TypeScript correcta. Repetido tras limpiar artefactos obsoletos. |
| `npm test` | exit 0; 7 archivos pasaron, 1 integración omitida; 31 pasaron y 12 se omitieron por `RUN_DB_INTEGRATION`. |
| `RUN_DB_INTEGRATION=true npm test` | ejecución final exit 0; 8/8 archivos y 43/43 pruebas. |
| `npm audit --omit=dev --audit-level=high` | exit 0; `found 0 vulnerabilities`. |
| `npm run db:migrate` inicial | exit 0; aplicó `202607300001_initial_schema.sql` y `202607300002_compliance_rules.sql`. |
| `npm run db:seed` inicial | exit 0; aplicó `seed:supabase/seed.sql`. |
| `npm run db:migrate` final | exit 0; `Migraciones al día.` |
| `npm run db:seed` final | exit 0; `Semillas al día.` |
| `npm run db:verify` | exit 0; `PostgreSQL conectado; migraciones y semilla verificadas.` |
| `npm run test:gemini-smoke` sin guard | exit 0; prueba omitida; 0 llamadas reales. |

La primera ejecución completa de PostgreSQL detectó una expectativa incorrecta
en el nuevo test de imagen: esperaba dos llamadas aunque Vitest limpia mocks
entre casos. Resultado: 42 pasaron y 1 falló. Se corrigió la expectativa a una
llamada dentro del caso y la repetición completa dio 43/43.

### PostgreSQL

Como el equipo no tenía Docker, PostgreSQL ni `DATABASE_URL`, se descargaron los
binarios portables oficiales PostgreSQL 15.18 de EDB y se levantó una instancia
aislada en `127.0.0.1:55432`. Finalizadas las pruebas:

- el servidor se detuvo correctamente;
- la carpeta temporal completa se movió a la Papelera;
- no quedó servicio ni instalación global;
- no se usó ni modificó una base remota.

### Android

El primer `.\gradlew.bat clean` falló porque el `java.exe` del PATH era Java 8.
Se definió temporalmente:

```powershell
$env:JAVA_HOME="C:\Users\Usuario\.jdks\openjdk-24.0.1"
```

Resultados repetidos con ese JDK:

| Comando | Resultado |
|---|---|
| `.\gradlew.bat clean` | exit 0 |
| `.\gradlew.bat testDebugUnitTest lintDebug assembleDebug` | exit 0; `BUILD SUCCESSFUL in 42s`; 56 tareas, 34 ejecutadas y 22 desde caché |

Lint escribió
`android-app/app/build/reports/lint-results-debug.html`. Gradle advirtió que
cuatro bibliotecas nativas no podían separarse de símbolos y las empaquetó sin
alterarlas; no fue un error.

APK:

```text
C:\Users\Usuario\Desktop\REPO\Nutri\android-app\app\build\outputs\apk\debug\app-debug.apk
```

- tamaño: 25.666.669 bytes;
- SHA-256:
  `5BA4DB178EAD6BDEFD9FAF799E7EEA35832D678EC801A0C561A3D0ADA1F2AB88`.

## 11. PostgreSQL, Supabase y contratos

- No hay diff en `supabase`, `backend/src/db` ni `docker-compose.yml`.
- Supabase remoto no fue contactado.
- Migraciones y semilla fueron verificadas en PostgreSQL 15.18 local.
- No hay diff en Android, rutas públicas ni esquemas REST.
- Android no contiene SDK ni clave Gemini.
- Se mantienen los tres endpoints y el JSON de análisis.
- La APK sigue comunicándose únicamente con el backend.

## 12. Render y CI

`render.yaml` y `.github/workflows/ci.yml` fueron parseados como YAML válido.
El Blueprint conserva plan gratuito, `rootDir: backend`, build/start, health
`/health`, secretos JWT, `DATABASE_URL`, SSL y migraciones.

Campos de Render:

| Variable | Acción |
|---|---|
| `DATABASE_URL` | ingresar manualmente la cadena Session Pooler de Supabase |
| `GEMINI_API_KEY` | ingresar manualmente como secreto |
| `GEMINI_MODEL` | queda en `gemini-2.5-flash-lite`, editable |
| `GEMINI_TIMEOUT_MS` | queda en `45000` |

CI usa mocks, define el guard de smoke como falso, no requiere una clave real,
ejecuta PostgreSQL y compila Android.

## 13. Auditorías finales

- `render.yaml`: válido y contiene todos los campos requeridos.
- `.env.example`: actualizado, sin clave.
- `package-lock.json`: actualizado; 0 referencias a la dependencia anterior.
- imports activos del SDK anterior: 0.
- variables activas `OPENAI_*`: 0.
- usos de la librería antigua `@google/generative-ai`: 0.
- patrones de una clave real Gemini/Google: 0.
- patrones inseguros de logging de base64/prompts/respuestas: 0.
- PNG 1x1 del smoke: decodificación válida, formato PNG, tamaño 1x1.
- diff de fuentes Android: ninguno.
- diff de fuentes de migración/datos: ninguno.

## 14. Referencias históricas a OpenAI

No quedan referencias activas en código, dependencias, configuración, README o
documentación operativa.

Persisten únicamente:

- `INFORME_ESTADO_M_TEAM_NUTRI.md`;
- `INFORME_MIGRACION_POSTGRES_RENDER_SUPABASE.md`;
- este informe de migración;
- el historial de Git y el nombre del archivo eliminado mostrado por Git hasta
  confirmar los cambios.

Los dos informes anteriores fueron marcados explícitamente como históricos.
Este informe necesita nombrar ambos proveedores para documentar la migración.

## 15. Obtener `GEMINI_API_KEY`

1. Entrar a [Google AI Studio](https://aistudio.google.com/apikey).
2. Iniciar sesión.
3. Crear o seleccionar un proyecto.
4. Generar una API key.
5. Copiarla sin publicarla.
6. En Render, abrir el servicio/Blueprint y cargarla como
   `GEMINI_API_KEY`.
7. Mantener `GEMINI_MODEL=gemini-2.5-flash-lite`.
8. No colocar la clave en Android, GitHub, Gradle, `BuildConfig`, recursos ni
   logs.
9. Revisar los límites gratuitos y la facturación vigentes antes de usarla.

Documentación oficial usada:

- [SDK de JavaScript/TypeScript](https://ai.google.dev/gemini-api/docs/libraries)
- [Claves de Gemini API](https://ai.google.dev/gemini-api/docs/api-key)
- [Entrada de imágenes](https://ai.google.dev/gemini-api/docs/image-understanding)
- [Salida estructurada](https://ai.google.dev/gemini-api/docs/structured-output)
- [Rate limits](https://ai.google.dev/gemini-api/docs/rate-limits)

## 16. Smoke test manual opcional

Sólo después de contar con la clave y autorizar una llamada:

```powershell
cd C:\Users\Usuario\Desktop\REPO\Nutri\backend
$env:GEMINI_API_KEY="clave_temporal"
$env:RUN_GEMINI_SMOKE_TEST="true"
npm run test:gemini-smoke
Remove-Item Env:GEMINI_API_KEY, Env:RUN_GEMINI_SMOKE_TEST
```

Sin el guard exacto `RUN_GEMINI_SMOKE_TEST=true`, el script termina sin llamar
al proveedor. Con el guard usa un PNG local 1x1, un solo intento, valida el JSON
y no imprime la clave.

## 17. Pendientes y elementos no verificados

- No se verificó una llamada real a Gemini.
- No se verificaron cuota, latencia ni precisión del modelo con fotos reales.
- No se desplegó Render ni se confirmó una URL pública.
- No se verificó conectividad a Supabase remoto; no se proporcionaron
  credenciales y no era necesario modificar datos.
- No se realizó una prueba física de cámara/red en un dispositivo; sí se
  compilaron pruebas, lint y APK.

Estos puntos requieren credenciales, autorización o infraestructura externa y
no invalidan la migración local.

## 18. Próximo paso exacto

Crear una clave en Google AI Studio y cargar en Render:

```text
DATABASE_URL=<Session Pooler real de Supabase>
GEMINI_API_KEY=<secreto real>
GEMINI_MODEL=gemini-2.5-flash-lite
```

Después, desplegar manualmente el Blueprint, comprobar `/health` y autorizar una
única ejecución del smoke test antes de probar los endpoints con una fotografía
no privada.
