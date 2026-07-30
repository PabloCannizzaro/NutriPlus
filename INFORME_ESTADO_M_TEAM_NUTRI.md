# Informe técnico de estado — M-Team Nutri

> **DOCUMENTO HISTÓRICO:** este informe describe el estado anterior a las
> migraciones PostgreSQL/Supabase y Gemini. Sus referencias a OpenAI no son
> instrucciones vigentes. La fuente de IA actual es
> `INFORME_MIGRACION_OPENAI_A_GEMINI.md`.

Fecha de auditoría: 30 de julio de 2026  
Repositorio inspeccionado: `C:\Users\Usuario\Desktop\REPO\Nutri`  
Alcance: inspección, compilaciones, pruebas, ejecución temporal de MySQL/backend y generación de APK. No se modificó el código de la aplicación.

## 1. Resumen ejecutivo

### Respuesta sencilla

M-Team Nutri está **parcialmente terminada como producto**, aunque la implementación técnica es amplia y compila. Existe una aplicación Android conectada a un backend real, una base MySQL completa, autenticación, perfil, objetivos, cámara, borradores, consultas, informes y rachas.

Lo comprobado durante esta auditoría:

- El backend instala dependencias, compila TypeScript, inicia y responde.
- MySQL 8.4.9 acepta las migraciones y semillas.
- Las 22 pruebas del backend, incluyendo integración con MySQL y OpenAI simulado, pasan.
- Android compila desde cero, sus 3 pruebas unitarias pasan y lint no presenta errores.
- Se generó una APK debug válida y firmada.
- La variante release también compila, pero su APK queda sin firmar.

Lo que no puede declararse terminado:

- No había celular ni emulador conectado; por eso no se verificaron instalación, cámara, biometría ni recorridos visuales reales.
- La APK debug usa `http://10.0.2.2:3000/`, dirección válida para el emulador Android, no para un celular físico.
- No existe `.env` configurado en el repositorio de trabajo.
- No se realizó una llamada real a OpenAI porque no se proporcionó una clave externa.
- No existe backend público desplegado ni URL HTTPS configurada.
- No hay firma release, keystore de distribución ni AAB final.

### Estado resumido

| Pregunta | Respuesta verificada |
|---|---|
| ¿La aplicación está terminada? | No como producto final; sí existe un prototipo debug avanzado y compilable. |
| ¿Está parcialmente terminada? | Sí. La lógica principal está implementada; faltan configuración, validación física y preparación productiva. |
| ¿Se puede ejecutar actualmente? | Sí en un entorno preparado con MySQL y backend. En celular real requiere cambiar la URL o desplegar el backend. |
| ¿El backend funciona? | Sí. Inició realmente, `/health` respondió 200 y se ejecutaron rutas autenticadas. |
| ¿Android compila? | Sí. Debug y release compilaron. |
| ¿La base de datos está preparada? | Sí. Se verificaron MySQL 8.4.9, 19 tablas, 2 migraciones y 3 reglas iniciales. |
| ¿OpenAI está implementado? | Sí, pero no se verificó una llamada real. Las pruebas usan un mock. |
| ¿Se puede generar una APK ahora? | Sí. Se generó `app-debug.apk`. |
| ¿Puede instalarse y utilizarse realmente? | La APK tiene formato y firma debug válidos, pero no se instaló por no haber dispositivo conectado. En un celular, la URL actual no alcanzará el backend. |
| ¿Qué es lo principal que falta? | Configurar/desplegar backend y MySQL, definir una URL accesible/HTTPS, configurar OpenAI, probar en hardware y firmar una release. |

Porcentaje aproximado completado: **85 %**. Este porcentaje representa implementación técnica y no certifica disponibilidad productiva.

## 2. Tecnologías y versiones reales

### Herramientas verificadas en el equipo

| Tecnología | Versión observada |
|---|---:|
| Windows | Windows 11, amd64 |
| Node.js | 24.16.0 |
| npm | 11.13.0 |
| Java | Eclipse Temurin 17.0.20 |
| Gradle Wrapper | 9.4.1 |
| Android Gradle Plugin | 9.2.1 |
| Plugin Compose/Kotlin | 2.3.21 |
| Android compile/target SDK | 37 |
| Android min SDK | 26, Android 8.0 |
| Android Build Tools instaladas | 36.0.0 |
| Android Platform Tools | 37.0.1 |
| MySQL usado en la prueba | 8.4.9 |
| TypeScript | 5.9.3 |
| Express | 5.2.1 |
| OpenAI SDK | 7.1.0 |
| Zod | 4.4.3 |
| Vitest | 4.1.10 |

### Dependencias Android relevantes

- Jetpack Compose BOM `2026.06.00`.
- Navigation Compose `2.9.8`.
- CameraX `1.6.1`.
- DataStore Preferences `1.2.1`.
- AndroidX Biometric `1.1.0`.
- ExifInterface `1.4.2`.
- Retrofit `2.11.0`.
- OkHttp `4.12.0`.
- Coroutines `1.10.2`.

### Backend

- Node.js, Express y TypeScript con módulos ESM.
- MySQL mediante `mysql2`.
- JWT mediante `jsonwebtoken`.
- Hash de contraseñas mediante `bcryptjs`.
- Multipart mediante `multer`.
- Rate limiting mediante `express-rate-limit`.
- Headers de seguridad mediante `helmet`.
- Job horario mediante `node-cron`.
- OpenAI Responses API mediante `openai`.

## 3. Funcionalidades implementadas

Los estados de esta tabla describen el sistema completo. Cuando el backend fue probado pero la pantalla Android no pudo ejecutarse en un dispositivo, se usa **Parcial** o **No se pudo verificar**, no “Completa”.

| Funcionalidad | Estado | Evidencia | Observaciones |
|---|---|---|---|
| Registro de usuario | Parcial | `AuthScreen.kt`, `AuthViewModel.kt`, `AuthRepository.kt`; `POST /api/auth/register`; `auth.service.ts`; integración HTTP 201 | Backend y persistencia fueron probados. No se ejecutó la pantalla en un dispositivo. |
| Inicio de sesión | Parcial | `AuthScreen.kt`; `POST /api/auth/login`; prueba `api.integration.test.ts` | Login real contra MySQL pasó; interfaz sólo compilada. |
| Sesión persistente | No se pudo verificar | `SecureSessionStore.kt`, `SessionManager.kt`, DataStore y Keystore | La implementación existe, pero requiere instalar, cerrar y reabrir la app. |
| Refresh token | Completa | `ApiClient.TokenAuthenticator`, `POST /api/auth/refresh`, `token.service.ts`, `rotateSession`; prueba de rotación | La prueba confirmó que el refresh token cambia y el anterior queda rotado. |
| Cierre de sesión | Parcial | `AuthRepository.logout`, `POST /api/auth/logout`, `revokeSession` | Ruta y cliente conectados; no se ejecutó el recorrido visual ni una prueba específica de logout. |
| Huella/biometría | No se pudo verificar | `MainActivity.kt`, `BiometricUnlockScreen.kt`, `KeystoreCrypto.kt`, `SecureSessionStore.kt` | Compila y usa `BiometricPrompt`; requiere hardware/emulador biométrico. |
| Perfil | Parcial | `ProfileScreen.kt`, `ProfileViewModel.kt`, `PUT /api/user/profile`; smoke test HTTP 200 | Backend real probado; pantalla no renderizada en dispositivo. |
| Altura | Completa | `heightCm` en `ApiModels.kt`, `user.schemas.ts`, `user_profiles.height_cm`; integración con valor 179 | Validación Android/backend y persistencia MySQL conectadas. |
| Peso actual | Completa | `currentWeightKg`, `POST /api/user/weight`, `weight_records`; integración HTTP 201 | Guarda registro y actualiza peso actual en transacción. |
| Historial de peso | Completa | `GET /api/user/weight-history`, `getWeightHistory`, `weight_records`, `WeightChart` | Dos pesos y consulta de historial se probaron en integración. |
| Tipo de ejercicio | Completa | `primaryExercise`, `ExerciseProfile`, `PUT /api/user/exercise-profile` | Ruta real respondió 200. |
| Gimnasio/fuerza | Completa | `strengthTraining`, selector de perfil, `exercise_profiles.strength_training` | Incluido en recomendación nutricional. |
| Días de ejercicio por semana | Completa | `daysPerWeek`, slider 0–7, validación Zod y `CHECK` MySQL | Probado con 3 días por semana. |
| Objetivo “Definición” | Completa | `NutritionDomain.goalOptions`, `goalTypeSchema`, `calculateNutrition`, `user_goals` | Catálogo exacto probado y recomendación real HTTP 200. |
| Objetivo “Mantener peso” | Completa | Mismos archivos; tests `nutrition-calculator.test.ts` | El backend mantiene calorías cercanas a mantenimiento. |
| Objetivo “Bajar gradualmente” | Completa | Mismos archivos; tests de cálculo | Usa déficit más suave. |
| Confirmación al cambiar objetivo | Completa | diálogo en `ProfileScreen.kt`; `confirmed: z.literal(true)`; prueba rechaza `false` | El backend impide cambios no confirmados. |
| Historial de objetivos | Completa | `goal_history`, `daily_targets`, `updateGoal` transaccional | El cambio crea vigencia desde la fecha actual sin reescribir historial. |
| Cálculo de calorías | Completa | `nutrition-calculator.ts`, Mifflin–St Jeor, pruebas unitarias | Probado para los tres objetivos y límites de edad/datos. |
| Cálculo de proteínas | Completa | `calculateNutrition`, 1.6–2.0 g/kg según objetivo/fuerza | Pruebas backend pasan. |
| Cálculo de carbohidratos | Completa | `calculateNutrition` calcula energía restante | Pruebas backend pasan. |
| Cálculo de grasas | Completa | `calculateNutrition`, mínimo por kg/porcentaje energético | Pruebas backend pasan. |
| Edición manual de macros | Parcial | `ProfileScreen.kt`, `saveManualGoal`, `updateGoalSchema` | Cliente y backend conectados; no se probó en dispositivo. |
| Pantalla principal | Parcial | `DashboardScreen.kt`, `DashboardViewModel.kt`, `GET /api/dashboard` | Endpoint real respondió 200; UI sólo compilada. |
| Gráfico calórico/macros | Parcial | `CalorieRing`, `MacroProgressCard`, Compose Canvas | Compila; no se inspeccionó visualmente en dispositivo. |
| Cámara | No se pudo verificar | `CameraMealScreen.kt`, `CameraCapture`, CameraX `1.6.1` | Permiso y captura están implementados; ADB no encontró dispositivos. |
| Campo complementario | Parcial | texto exacto en `CaptureReview`, límite 2000; `contextText` backend | Conectado al multipart; pantalla no ejecutada. |
| Compresión/orientación de foto | No se pudo verificar | `ImageCompressor.kt`, EXIF, dimensión 1600 px, objetivo 4.5 MB | Código compila, pero no se procesó una foto real de CameraX. |
| Envío de imagen al backend | Parcial | `NutriRepository.analyzeMeal`, Retrofit multipart, `POST /api/meals/analyze` | Multipart backend probado con imagen simulada; no desde Android real. |
| Integración real con OpenAI | No se pudo verificar | `integrations/openai/nutrition-ai.ts`, `OPENAI_API_KEY`, SDK 7.1.0 | Implementación real existe; no hubo clave externa ni llamada facturable. |
| Análisis estructurado | Completa | `mealAnalysisSchema`, `zodTextFormat`, `validateMealAnalysis`; 3 pruebas de esquema | Rechaza negativos, confianza inválida y totales inconsistentes. |
| Reintento de análisis inválido | Completa | bucle de 2 intentos en `OpenAiNutritionAi.analyzeMeal` | Verificado por inspección/compilación, no contra una respuesta real. |
| Edición del análisis | Parcial | `DraftReviewScreen.kt`, `EditableMealItem`, `PUT /api/meals/drafts/:id` | Servicio integrado y prueba REST pasan; UI no ejecutada. |
| Confirmación de comidas | Parcial | `confirmDraft`, transacción, `POST /drafts/:id/confirm`; integración | Conversión y recálculo probados en backend; no desde Android real. |
| Descarte de borradores | Parcial | diálogo en `DraftReviewScreen`; `DELETE /drafts/:id`; `removeTemporaryImage` | Descarte y ausencia posterior probados; diálogo no probado visualmente. |
| Historial de comidas | Parcial | `GET /api/meals`, pestaña Historial en `ReportsScreen`, `MealCard` | Endpoint real respondió 200; pantalla no ejecutada. |
| Detalle de comida | Parcial | `MealDetailScreen.kt`, `MealDetailViewModel`, `GET /api/meals/:id` | Conectado y compilado. |
| Edición de comida confirmada | Completa | `PUT /api/meals/:id`, `updateMeal`, recálculo de fecha vieja/nueva | Integración confirmó modificación y totales. |
| Eliminación de comida | Completa | `DELETE /api/meals/:id`, `deleteMeal`, transacción | Integración confirmó 204, 404 posterior y recálculo. |
| Chat de consultas | Parcial | `ConsultationScreen.kt`, `ConsultationViewModel.kt`, `POST /api/consultations` | Integración usa mock y confirmó separación; OpenAI real no probado. |
| Consultas con imagen | Parcial | `CameraCapture`, `sendImage`, `POST /api/consultations/image` | Implementada y compila; no existe prueba automatizada completa ni prueba física. |
| Separación consulta/registro | Completa | tablas `consultation_*`; prueba compara dashboard antes/después | La integración confirmó que los macros no cambian. |
| Racha de días | Completa | `daily.service.ts`, `calculateStreakMetrics`, `GET /api/streak`; 3 tests | Incluye corrección de racha antigua y días no consecutivos. |
| Cierre diario por zona horaria | Completa | `jobs/daily-close.ts`, cron horario, `recalculateDay` | Implementado y servicios probados; el cron prolongado no se dejó 24 horas. |
| Informe diario | Parcial | `GET /api/reports/daily`, `ReportsScreen` | Endpoint real respondió 200; pantalla no ejecutada. |
| Informe semanal | Parcial | `GET /api/reports/weekly`, `RangeReportContent`, gráficos | Endpoint e integración pasan; UI no ejecutada. |
| Informe mensual | Parcial | `GET /api/reports/monthly`, calendario/peso/frecuentes | Endpoint real respondió 200; UI no ejecutada. |
| Manejo de errores | Parcial | `errorHandler`, `ApiException.kt`, `UiState`, `ErrorState` | 401/validaciones probados. Sin clave, análisis devuelve 502; offline/UI no se probó. |
| Seguridad de tokens | Parcial | AES-GCM Keystore, DataStore, JWT rotativo y hash SHA-256 | Backend probado; protección del dispositivo no se verificó dinámicamente. |
| Pruebas automatizadas | Parcial | 22 backend; 3 Android JVM; workflow CI | Buen backend, pero faltan tests instrumentados/UI, CameraX y biometría. |
| Generación APK debug | Completa | `assembleDebug`, archivo real y firma v2 verificada | APK disponible, pero no instalada en hardware. |
| APK release | Parcial | `assembleRelease` exitoso, R8/lint vital pasan | `app-release-unsigned.apk` no tiene firma y no puede distribuirse así. |

## 4. Arquitectura actual

### Estructura

```text
Nutri/
├── android-app/                 Aplicación Android
│   ├── app/src/main/java/
│   ├── app/src/test/
│   └── gradlew.bat
├── backend/                     API REST
│   ├── src/modules/
│   ├── src/integrations/openai/
│   ├── src/jobs/
│   └── package.json
├── database/
│   ├── migrations/
│   └── seeds/
├── docs/
├── scripts/
├── docker-compose.yml
└── .env.example
```

### Diagrama

```text
Aplicación Android (Compose)
        │
        │ Retrofit + JSON/multipart + JWT
        ▼
Backend Express/TypeScript
        ├──────────────► MySQL 8.4
        │
        └──────────────► OpenAI Responses API
```

Android nunca contiene la clave de OpenAI.

### Puntos de entrada

- Android: `android-app/app/src/main/java/com/mteam/nutri/MainActivity.kt`.
- Application/container Android: `NutriApplication.kt` y `AppContainer.kt`.
- Navegación: `navigation/NutriNavigation.kt`.
- Backend compilado: `backend/src/server.ts`.
- Construcción de Express: `backend/src/app.ts`.
- Migraciones: `backend/src/db/migrate.ts`.
- Semillas: `backend/src/db/seed.ts`.
- Esquema principal: `database/migrations/001_initial_schema.sql`.

### Android

- Una actividad Compose.
- MVVM por función: auth, dashboard, perfil, cámara, borrador, comidas, consultas e informes.
- ViewModels exponen `StateFlow`.
- Repositorios encapsulan Retrofit.
- `ApiClient` agrega access token y rota refresh token bajo mutex ante 401.
- DataStore conserva la sesión; Android Keystore cifra tokens con AES-GCM.
- BiometricPrompt desbloquea la sesión local; los datos biométricos no salen del dispositivo.

### Backend

- Rutas Express separadas por módulos.
- Esquemas Zod antes de servicios/SQL.
- Servicios contienen transacciones y reglas.
- MySQL usa placeholders; los límites paginados son enteros previamente validados.
- Middleware central de autenticación y errores.
- Helmet, CORS, límites de cuerpos y rate limiting.
- Job horario para cierre diario y limpieza.

### Fotografías y borradores

1. CameraX toma una foto nueva; no hay selector de galería.
2. Android corrige EXIF, reduce resolución y comprime.
3. Retrofit envía multipart al backend.
4. Backend valida tamaño y firma JPEG/PNG/WebP.
5. La imagen de comida se almacena temporalmente.
6. OpenAI produce una respuesta estructurada.
7. MySQL guarda `meal_drafts` y `meal_draft_items`.
8. El borrador no participa en totales.
9. Confirmar crea `meals`/`meal_items`, recalcula y elimina borrador/foto.
10. Descartar elimina borrador/foto.

Las fotos de consulta se procesan en memoria y no se guardan como comida.

### Objetivos y rachas

- El cálculo energético está en `nutrition-calculator.ts`.
- El historial vive en `goal_history`.
- `daily_targets` preserva el objetivo efectivo del día.
- `daily_summaries` contiene consumo/estado.
- `recalculateStreakWithConnection` calcula racha actual y mejor racha.
- Las reglas por objetivo viven en `compliance_rules`.

## 5. Verificación real ejecutada

### Backend

| Comando/acción | Resultado | Correcto | Observaciones |
|---|---|---:|---|
| `node --version` | `v24.16.0` | Sí | Cumple `>=22`. |
| `npm --version` | `11.13.0` | Sí | Herramienta disponible. |
| `cd backend; npm ci` | 210 paquetes instalados/auditados | Sí | Lockfile válido. |
| `npm run typecheck` | TypeScript sin errores | Sí | Incluido en quality. |
| `npm test` sin DB integration | 13 pasadas, 9 omitidas | Sí | Las 9 requieren `RUN_DB_INTEGRATION=true`. |
| `npm run build` | Generó `backend/dist` | Sí | Imports y rutas compilan. |
| `npm audit --omit=dev --audit-level=high` | 0 vulnerabilidades | Sí | Resultado al momento de la auditoría. |
| Inicio MySQL temporal | `mysqld is alive`, versión 8.4.9 | Sí | Instancia aislada de auditoría. |
| `npm run db:migrate` | Sin migraciones pendientes/errores | Sí | Dos migraciones registradas. |
| `npm run db:seed` | Semilla aplicada | Sí | Tres reglas. |
| `RUN_DB_INTEGRATION=true npm test` | 22/22 pruebas pasadas | Sí | OpenAI fue simulado. |
| `node dist/server.js` | Servidor escuchó en puerto 3000 | Sí | Proceso real, luego detenido. |
| `GET /health` | HTTP 200 | Sí | Cuerpo `status: ok`. |
| `GET /api/user/profile` sin token | HTTP 401 | Sí | Protección aplicada. |
| Smoke REST autenticado | Registro 201; perfil, ejercicio, meta, historial, dashboard, informes y racha 200 | Sí | Ejecutado contra servidor y MySQL reales. |
| Análisis sin `OPENAI_API_KEY` | HTTP 502 `MEAL_ANALYSIS_FAILED` | Controlado | No prueba conectividad real; el error oculta el 503 inicial tras el reintento. |

No se encontraron errores de compilación TypeScript, rutas o imports.

### Android

| Comando/acción | Resultado | Correcto | Observaciones |
|---|---|---:|---|
| `android-app\gradlew.bat --version` | Gradle 9.4.1 / JDK 17.0.20 | Sí | Wrapper real localizado. |
| `.\gradlew.bat --no-daemon clean` | Build successful | Sí | Limpieza desde cero. |
| `.\gradlew.bat --no-daemon testDebugUnitTest lintDebug assembleDebug` | Build successful | Sí | APK regenerada. |
| Tests Android | 3 pasadas, 0 fallos/errores | Sí | Sólo pruebas JVM de dominio. |
| Android lint | 0 errores, 13 advertencias | Sí con advertencias | Actualizaciones disponibles y carpeta adaptive icon `v26`; no bloquean. |
| `assembleRelease` | Build successful | Sí | R8, shrink resources y lint vital pasaron. |
| `apksigner verify app-debug.apk` | Firma v2 válida, 1 firmante debug | Sí | Firma de desarrollo Android. |
| `apksigner verify app-release-unsigned.apk` | No verifica: sin firma | Esperado | No es distribuible aún. |
| `adb devices -l` | Ningún dispositivo | No se pudo verificar | Impidió instalación y pruebas físicas. |

Gradle informó que algunas bibliotecas nativas no pudieron ser “stripped” y se empaquetaron intactas. Es una advertencia, no un fallo.

## 6. APK actual

### APK debug

- Nombre: `app-debug.apk`.
- Tipo: debug.
- Paquete: `com.mteam.nutri.debug`.
- Versión: `1.0.0-debug`, versionCode 1.
- Min SDK: 26.
- Target SDK: 37.
- Ruta relativa:

```text
android-app/app/build/outputs/apk/debug/app-debug.apk
```

- Ruta absoluta:

```text
C:\Users\Usuario\Desktop\REPO\Nutri\android-app\app\build\outputs\apk\debug\app-debug.apk
```

- Tamaño: 25.666.669 bytes, aproximadamente 24,48 MiB.
- Fecha/hora verificada: 2026-07-30 14:29:35.
- SHA-256:

```text
0A0969E67ADFD3B82B567934B0619BCD8A5360C3413B56DC5334B75D21BA57EC
```

- Firma: Android Debug, RSA 2048, APK Signature Scheme v2.
- Puede abrirse como APK instalable: el formato/firma son válidos.
- Instalación real: no se verificó, porque `adb devices` no mostró dispositivos.
- Backend requerido: sí.
- URL incluida:

```text
http://10.0.2.2:3000/
```

- Tráfico HTTP debug: permitido.

### Qué debería funcionar después de configurar el entorno

- Registro, login y refresh.
- Perfil, altura, peso, ejercicio y objetivos.
- Dashboard, comidas e informes.
- Cámara/borrador/confirmación.
- Consultas.
- Biometría local.

### Qué no funcionará con la APK actual en un celular físico

La conexión al backend, porque `10.0.2.2` es una dirección especial del emulador. En un teléfono debe usarse la IP LAN del equipo o una URL pública HTTPS y regenerar la APK.

Los análisis/consultas tampoco funcionarán sin `OPENAI_API_KEY` válida en el backend.

### APK release

Se generó:

```text
android-app/app/build/outputs/apk/release/app-release-unsigned.apk
```

Tamaño aproximado: 3,0 MiB. Compila/minifica, pero está sin firma. Además usa la misma URL HTTP de emulador y la variante release tiene `usesCleartextTraffic=false`, por lo que su red quedaría bloqueada incluso en emulador hasta configurar HTTPS.

## 7. Cómo obtener la APK

### Método A: Android Studio

1. Abrir esta carpeta, no la raíz completa:

```text
C:\Users\Usuario\Desktop\REPO\Nutri\android-app
```

2. Configurar Gradle JDK 17.
3. Instalar Android SDK Platform 37 y Build Tools 36.0.0.
4. Esperar “Gradle Sync” sin errores.
5. Seleccionar variante `debug` en Build Variants.
6. Ir a `Build` → `Build APK(s)` o `Build` → `Generate App Bundles or APKs` → `Generate APKs`.
7. Usar el enlace “locate” que muestra Android Studio.
8. Verificar que el archivo sea:

```text
app\build\outputs\apk\debug\app-debug.apk
```

### Método B: terminal de Windows

```powershell
cd C:\Users\Usuario\Desktop\REPO\Nutri\android-app
$env:JAVA_HOME="C:\ruta\a\JDK17"
.\gradlew.bat clean
.\gradlew.bat testDebugUnitTest lintDebug assembleDebug
```

Resultado:

```text
C:\Users\Usuario\Desktop\REPO\Nutri\android-app\app\build\outputs\apk\debug\app-debug.apk
```

En Linux/macOS:

```bash
cd android-app
./gradlew clean
./gradlew testDebugUnitTest lintDebug assembleDebug
```

## 8. Instalación en un celular

### Mediante transferencia de archivo

1. Primero corregir la URL del backend y recompilar si se desea usar la app, no sólo instalarla.
2. Copiar `app-debug.apk` por USB, almacenamiento compartido, nube o mensajería privada.
3. En el teléfono, abrir la APK desde Archivos.
4. Android pedirá autorizar “Instalar aplicaciones desconocidas” para la app que abrió el archivo.
5. Habilitar el permiso sólo para esa fuente.
6. Confirmar “Instalar”.
7. Abrir M-Team Nutri.
8. La app solicitará cámara cuando se abra el flujo de foto.
9. La biometría aparece al activarla desde perfil y requiere una biometría fuerte configurada.

Advertencias posibles:

- Play Protect puede advertir que es una app de desarrollo.
- Una APK debug no está destinada a Play Store.
- Android 7 o anterior no es compatible.
- Si ya existe el mismo paquete firmado con otra clave, se debe desinstalar primero, perdiendo sus datos locales.

### Mediante ADB

Requisitos:

- Opciones de desarrollador.
- Depuración USB.
- Cable USB.
- Controlador del fabricante si Windows lo requiere.
- Android Platform Tools.
- Aceptar en el teléfono la huella RSA del equipo.

Comando:

```powershell
C:\Users\Usuario\Desktop\REPO\Nutri\.tooling\android-sdk\platform-tools\adb.exe devices
C:\Users\Usuario\Desktop\REPO\Nutri\.tooling\android-sdk\platform-tools\adb.exe install -r "C:\Users\Usuario\Desktop\REPO\Nutri\android-app\app\build\outputs\apk\debug\app-debug.apk"
```

Durante esta auditoría no se ejecutó `adb install` porque no había dispositivos conectados.

## 9. Backend necesario

La APK no es autónoma. Registro, login, datos, informes y OpenAI dependen del backend.

### Configuración inicial

Desde la raíz:

```powershell
Copy-Item .env.example .env
```

Editar `.env` con valores propios. No se encontró `.env` real en la auditoría.

### Variables de entorno

Ejemplo deliberadamente falso:

```env
NODE_ENV=development
PORT=3000
APP_ORIGIN=http://localhost:3000
LOG_LEVEL=info

DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=m_team_nutri
DB_USER=usuario_local
DB_PASSWORD=contraseña_local
DB_CONNECTION_LIMIT=10

JWT_ACCESS_SECRET=secreto_access_de_32_caracteres_o_mas
JWT_REFRESH_SECRET=secreto_refresh_distinto_de_32_caracteres_o_mas
JWT_ACCESS_TTL=15m
JWT_REFRESH_TTL=30d
BCRYPT_ROUNDS=12

OPENAI_API_KEY=colocar_clave_aqui
OPENAI_MODEL=gpt-5.6-luna
OPENAI_TIMEOUT_MS=45000

MAX_IMAGE_BYTES=5242880
IMAGE_RETENTION_MINUTES=60
UPLOAD_DIRECTORY=uploads

DAILY_CALORIE_MIN_RATIO=0.90
DAILY_CALORIE_MAX_RATIO=1.10
DAILY_PROTEIN_MIN_RATIO=0.90
TRUST_PROXY=false
```

`TRUST_PROXY` tiene valor por defecto en el código, aunque no aparece actualmente en `.env.example`.

### Base y backend

Con Docker:

```powershell
cd C:\Users\Usuario\Desktop\REPO\Nutri
docker compose up -d mysql
```

Con MySQL local:

```powershell
mysql -u root -p < database\create_database.sql
```

La contraseña de ejemplo de ese SQL debe cambiarse.

Después:

```powershell
cd C:\Users\Usuario\Desktop\REPO\Nutri\backend
npm ci
npm run db:migrate
npm run db:seed
npm run dev
```

Para código compilado:

```powershell
npm run build
npm start
```

Comprobación:

```powershell
Invoke-RestMethod http://127.0.0.1:3000/health
```

Debe devolver `status: ok`.

Rutas que respondieron realmente durante la auditoría:

- `/api/auth/register`
- `/api/user/profile`
- `/api/user/exercise-profile`
- `/api/user/goal/recommendation`
- `/api/user/goal`
- `/api/user/weight`
- `/api/user/weight-history`
- `/api/dashboard`
- `/api/meals`
- `/api/consultations`
- `/api/reports/daily`
- `/api/reports/weekly`
- `/api/reports/monthly`
- `/api/streak`

## 10. Conexión entre celular y backend

La base URL está escrita en:

```text
android-app/app/build.gradle.kts
```

Valor actual:

```kotlin
buildConfigField("String", "API_BASE_URL", "\"http://10.0.2.2:3000/\"")
```

### Emulador

`10.0.2.2` representa al equipo anfitrión desde el emulador estándar. Con backend en el puerto 3000 debería ser correcto.

### Celular físico en la misma red

1. Ejecutar `ipconfig`.
2. Buscar la dirección IPv4 del adaptador Wi-Fi, por ejemplo `192.168.1.50`.
3. Cambiar temporalmente el valor a:

```kotlin
buildConfigField("String", "API_BASE_URL", "\"http://192.168.1.50:3000/\"")
```

4. Recompilar la APK debug.
5. Asegurar que teléfono y PC están en la misma red.
6. Permitir entrada TCP 3000 en el Firewall de Windows para red privada.
7. Probar desde el navegador del teléfono:

```text
http://192.168.1.50:3000/health
```

El backend llama a `app.listen(PORT)` sin restringir explícitamente a localhost, pero firewall, router o aislamiento Wi-Fi pueden impedir acceso.

La variante debug permite HTTP. La release lo bloquea.

### Backend público

Para usar la aplicación fuera de la red local:

- desplegar el backend;
- usar MySQL remoto;
- configurar secretos;
- obtener URL HTTPS;
- cambiar `API_BASE_URL` a esa URL;
- generar/firma una release nueva.

### CORS y red

- Desarrollo: backend acepta orígenes.
- Producción: usa `APP_ORIGIN`.
- CORS normalmente no limita una app Android nativa, pero sí clientes web.
- No hay `networkSecurityConfig` específico; se usa `usesCleartextTraffic`.
- Debug: `true`.
- Release: `false`.

## 11. Despliegue del backend

### Preparación existente

- `npm run build`.
- `npm start` ejecuta `node dist/server.js`.
- `PORT` es configurable.
- `/health` existe.
- Todas las credenciales se leen del entorno.
- `TRUST_PROXY` es configurable.
- Docker Compose prepara MySQL local.
- GitHub Actions valida backend/MySQL/Android.

### Ausencias

No se encontraron:

- `railway.json`.
- `render.yaml`.
- `Procfile`.
- URL pública.
- proyecto de hosting conectado.
- migración automática específica de proveedor.

El backend está **parcialmente preparado para despliegue**, no desplegado.

Para Railway/Render u otro:

1. Build: `cd backend && npm ci && npm run build`.
2. Migración de release: `cd backend && npm run db:migrate && npm run db:seed`.
3. Start: `cd backend && npm start`.
4. Configurar todas las variables.
5. Usar MySQL accesible desde el proveedor.
6. Configurar health check `/health`.
7. Exponer HTTPS.

### Fotografías en hosting

Las imágenes de comida son temporales y se eliminan al confirmar/descartar o por job. Aun así:

- `UPLOAD_DIRECTORY` debe ser escribible.
- En hosting con filesystem efímero se perderán al reiniciar, coherente con retención temporal.
- En varias instancias, un directorio local no se comparte y la limpieza puede no observar archivos de otra instancia.
- No debe exponerse esa carpeta públicamente.

## 12. OpenAI

### Implementación

Archivo:

```text
backend/src/integrations/openai/nutrition-ai.ts
```

Endpoints:

- `POST /api/meals/analyze`
- `POST /api/consultations`
- `POST /api/consultations/image`

Variable:

```env
OPENAI_API_KEY=colocar_clave_aqui
```

Modelo actual:

```text
gpt-5.6-luna
```

### Flujo

- Imagen enviada como data URL base64 a Responses API.
- Texto complementario y contexto físico/objetivo se incluyen en el prompt.
- Se usa `responses.parse` y `zodTextFormat`.
- `output_parsed` pasa a `validateMealAnalysis`.
- Zod exige todos los campos, no negativos y confianza 0–1.
- Una verificación adicional compara totales con suma de alimentos.
- Hay un segundo intento controlado.
- Si ambos fallan, devuelve `MEAL_ANALYSIS_FAILED`.

### Estado real

La aplicación usa OpenAI real en producción; no existe simulador de runtime. Las pruebas reemplazan `NutritionAi` mediante `setNutritionAiForTests`.

Se puede probar sin gastar créditos:

- validaciones;
- esquema;
- borradores;
- confirmación;
- consultas separadas;
- resto de backend;

pero sólo mediante las pruebas automatizadas con mock. No puede obtenerse un análisis exitoso desde la app sin una clave válida y acceso al modelo.

Durante la auditoría, con clave vacía, la ruta respondió:

```text
HTTP 502
MEAL_ANALYSIS_FAILED
```

Esto es controlado, aunque sería más preciso preservar `AI_NOT_CONFIGURED`/503 en lugar de convertirlo después del reintento.

Para verificar OpenAI:

1. Configurar una clave válida en el backend.
2. Reiniciar el servidor.
3. Registrar/iniciar sesión.
4. Enviar una imagen real por Android o multipart.
5. Esperar HTTP 201 con borrador.
6. Confirmar que no aparezcan claves/imágenes en logs.

## 13. Base de datos

### Motor y archivos

- Motor: MySQL 8.4/InnoDB.
- Nombre esperado: `m_team_nutri`.
- Creación: `database/create_database.sql`.
- Migraciones:
  - `001_initial_schema.sql`
  - `002_compliance_rules.sql`
- Semilla: `database/seeds/001_minimum_data.sql`.
- Atajo CLI: `database/schema.sql`.

### Tablas verificadas

1. `schema_migrations`
2. `users`
3. `user_profiles`
4. `exercise_profiles`
5. `user_goals`
6. `goal_history`
7. `daily_targets`
8. `user_sessions`
9. `biometric_preferences`
10. `weight_records`
11. `meal_drafts`
12. `meal_draft_items`
13. `meals`
14. `meal_items`
15. `consultation_threads`
16. `consultation_messages`
17. `daily_summaries`
18. `streaks`
19. `compliance_rules`

La semilla creó tres reglas, una por objetivo.

### Relaciones

- Perfil, ejercicio, meta, biometría y racha dependen de usuario.
- Sesiones, pesos, borradores, comidas, consultas, objetivos históricos y resúmenes pertenecen a usuario.
- Items dependen de su borrador/comida con eliminación en cascada.
- Mensajes dependen de conversaciones.
- Hay índices por propietario/fecha, estados y expiración.
- Existen `CHECK`, `UNIQUE`, enums y claves foráneas.

### Coherencia con backend

No se detectaron tablas/columnas faltantes durante la prueba. La suite completa ejecutó autenticación, perfil, ejercicio, metas, pesos, borradores, comidas, consultas, informes y rachas contra ese esquema.

Las dos migraciones figuraron aplicadas. Esto sólo acredita la instancia temporal de auditoría. Cada instalación nueva debe ejecutar migraciones.

## 14. Qué falta hacer

### Bloqueantes para uso real/final

| Pendiente | Prioridad | Componente | Dificultad | Archivos involucrados | Solución recomendada |
|---|---|---|---|---|---|
| Configurar `.env`, MySQL y secretos reales | Bloqueante | Backend/DB | Media | `.env.example`, `database/*`, `backend/src/config/env.ts` | Crear entorno, secretos aleatorios, base y migraciones. |
| Cambiar URL de emulador para celular real | Bloqueante para celular | Android/red | Baja | `android-app/app/build.gradle.kts` | Usar IP LAN en debug o URL HTTPS pública y recompilar. |
| Hacer accesible el backend desde el teléfono | Bloqueante para celular | Infraestructura | Media | servidor, firewall, router o hosting | Abrir puerto sólo en red privada o desplegar HTTPS. |
| Configurar `OPENAI_API_KEY` | Bloqueante para IA | Backend/OpenAI | Baja | `.env`, `nutrition-ai.ts` | Inyectar clave válida sólo en backend y verificar un 201 real. |
| Firmar release y configurar HTTPS | Bloqueante para distribución | Android/infra | Alta | `app/build.gradle.kts`, keystore externo | Crear keystore autorizado, signingConfig y URL HTTPS. |

### Importantes

| Pendiente | Prioridad | Componente | Dificultad | Archivos involucrados | Solución recomendada |
|---|---|---|---|---|---|
| Probar instalación y recorrido en celular | Importante | Android | Media | APK, cámara, biometría, red | Ejecutar checklist completo en al menos un Android 8+ y uno reciente. |
| Probar OpenAI real | Importante | Backend/IA | Media | `nutrition-ai.ts`, endpoints de IA | Usar cuenta de prueba, fotos representativas y controlar costo/latencia. |
| Agregar tests instrumentados/UI | Importante | Android | Alta | `app/src/androidTest` | Cubrir auth, navegación, perfil, borrador e informes; usar fakes. |
| Agregar pruebas de CameraX/biometría | Importante | Android | Alta | camera/security/MainActivity | Tests instrumentados y validación manual en hardware. |
| Corregir código de error sin clave | Importante | Backend | Baja | `nutrition-ai.ts` | No envolver `AI_NOT_CONFIGURED` en el reintento; conservar 503. |
| Preparar despliegue reproducible | Importante | Backend | Media | nuevo config de proveedor, README/CI | Definir build/start/migración/health y rollback. |
| Resolver red release | Importante | Android | Media | `build.gradle.kts`, manifest | Usar HTTPS por ambiente, no URL HTTP fija. |
| Completar pruebas de logout/consulta con imagen | Importante | Backend | Media | `api.integration.test.ts` | Añadir casos específicos con mock. |

### Opcionales/mejoras

| Pendiente | Prioridad | Componente | Dificultad | Archivos involucrados | Solución recomendada |
|---|---|---|---|---|---|
| Actualizar dependencias señaladas por lint | Opcional | Android | Media | `app/build.gradle.kts`, wrapper | Actualizar por grupos y repetir regresión. |
| Mejorar selector de fecha/hora de comida | Opcional | Android UI | Baja | `MealDetailScreen.kt` | Sustituir edición ISO manual por date/time picker. |
| Mejorar permiso de cámara denegado permanentemente | Opcional | Android UX | Baja | `CameraMealScreen.kt` | Ofrecer enlace a Ajustes. |
| Agregar observabilidad productiva | Opcional | Backend | Media | middleware/server | Métricas y trazas sin cuerpos, tokens ni imágenes. |
| Automatizar AAB/artefactos release | Opcional hasta publicar | CI/Android | Media | workflow Gradle | Job manual protegido por secretos de firma. |
| Configurar backups/retención legal | Opcional para prototipo, importante en producción | Datos | Alta | infraestructura | Política, cifrado, restauración y eliminación de cuenta. |

## 15. Orden recomendado

### Etapa 1: entorno local reproducible

- Objetivo: levantar backend y DB sin herramientas temporales.
- Tareas: crear `.env`, iniciar MySQL, migrar y sembrar.
- Dependencias: Node 22+, MySQL 8.4.
- Resultado: `/health` 200 y `npm test` 22/22.
- Verificación: registrar usuario mediante REST.

### Etapa 2: conectividad del dispositivo

- Objetivo: que el teléfono alcance al backend.
- Tareas: decidir LAN o despliegue, cambiar `API_BASE_URL`, firewall y recompilar.
- Dependencia: etapa 1.
- Resultado: el navegador del teléfono abre `/health`.
- Verificación: registro/login desde app.

### Etapa 3: OpenAI real

- Objetivo: obtener un borrador desde una foto.
- Tareas: configurar clave, comprobar modelo, límites y costos.
- Dependencias: backend y conectividad.
- Resultado: `/api/meals/analyze` devuelve 201.
- Verificación: revisar esquema, editar, descartar y confirmar.

### Etapa 4: prueba física completa

- Objetivo: validar criterios de aceptación.
- Tareas: cámara, rotación, biometría, reingreso, offline, refresh, historial e informes.
- Dependencias: etapas 1–3.
- Resultado: checklist sin defectos críticos.
- Verificación: evidencias de ejecución en dispositivo.

### Etapa 5: calidad pendiente

- Objetivo: reducir riesgo de regresión.
- Tareas: tests instrumentados, consulta con imagen, logout, error OpenAI sin clave.
- Dependencia: flujo estable.
- Resultado: CI cubre backend y Android crítico.
- Verificación: pipeline verde.

### Etapa 6: despliegue

- Objetivo: usar la app fuera de la LAN.
- Tareas: hosting, MySQL gestionado, HTTPS, proxy, health, migraciones, directorio temporal.
- Dependencias: pruebas reales satisfactorias.
- Resultado: URL pública estable.
- Verificación: health externo y app debug apuntando a HTTPS.

### Etapa 7: versión final

- Objetivo: APK/AAB distribuible.
- Tareas: keystore autorizado, signingConfig, secretos CI, versión, release notes.
- Dependencias: backend público y pruebas.
- Resultado: APK release firmada y AAB.
- Verificación: `apksigner verify`, instalación limpia y pruebas de regresión.

## 16. Debug, release y AAB

### APK debug

- Firma automática de desarrollo.
- Incluye sufijo de paquete `.debug`.
- Permite HTTP.
- Adecuada para pruebas internas.
- Es la APK válida generada actualmente.

### APK release

- Minificada con R8 y recursos reducidos.
- Paquete `com.mteam.nutri`.
- Bloquea HTTP.
- Se compiló, pero quedó sin firmar.
- No debe distribuirse hasta configurar URL HTTPS y firma.

### AAB

Un Android App Bundle se genera normalmente con:

```powershell
.\gradlew.bat bundleRelease
```

El proyecto Android puede producirlo, pero no existe configuración de firma release ni proceso de publicación. No se generó ni publicó un AAB en esta auditoría.

### Para completar release

1. Crear un keystore fuera del repositorio, con autorización del propietario.
2. Guardar alias/contraseñas en un gestor de secretos.
3. Añadir `signingConfig` sin valores escritos en código.
4. Configurar `API_BASE_URL` HTTPS por variante/entorno.
5. Incrementar versionCode/versionName.
6. Ejecutar tests, lint y `assembleRelease`/`bundleRelease`.
7. Verificar firma.
8. Instalar release en dispositivo limpio.
9. Preparar ficha, privacidad, capturas y requisitos de Google Play.

No se creó ninguna clave privada.

## 17. Solución de problemas

### “La aplicación no se instala”

- Verificar Android 8.0/API 26 o superior.
- Habilitar instalación desde esa fuente.
- Confirmar que el archivo no esté incompleto usando SHA-256.
- Si hay paquete con firma distinta, desinstalarlo primero.

### “Hay conflicto con otro paquete”

Debug usa `com.mteam.nutri.debug`. Una versión debug anterior firmada con otro certificado puede entrar en conflicto. Desinstalar esa versión o usar la misma firma.

### “La aplicación se cierra”

- Obtener `adb logcat`.
- Revisar Android Keystore/biometría y permisos.
- Confirmar SDK compatible.
- No se observó crash porque no hubo ejecución física.

### “No se conecta al servidor”

- La APK actual apunta a `10.0.2.2`, sólo emulador.
- En teléfono usar IP LAN o HTTPS pública.
- Confirmar backend encendido y puerto 3000.
- Probar `/health` desde el teléfono.
- Revisar Firewall de Windows.

### “La cámara no abre”

- Otorgar permiso de cámara.
- Verificar que otra app no la esté usando.
- Confirmar que el dispositivo tenga cámara disponible.
- Reabrir la app; la captura usa cámara trasera predeterminada.

### “La huella no aparece”

- Configurar biometría fuerte en Android.
- El dispositivo/emulador debe soportar BiometricPrompt.
- Activarla desde Perfil.
- Si cambió la biometría, ingresar nuevamente con contraseña.

### “El inicio de sesión falla”

- Verificar conexión al backend.
- Confirmar migraciones.
- Revisar formato de email y contraseña.
- Mirar respuesta de API sin registrar tokens.

### “La base no conecta”

- Verificar host/puerto/usuario/base.
- Probar con cliente MySQL.
- Ejecutar migraciones/semillas.
- Revisar permisos del usuario sobre `m_team_nutri`.

### “OpenAI no responde”

- Confirmar `OPENAI_API_KEY` y modelo.
- Revisar saldo/permisos/rate limits.
- Confirmar salida a internet del backend.
- El error sin clave observado fue `MEAL_ANALYSIS_FAILED` 502.

### “Compila pero no muestra datos”

- La UI depende de endpoints autenticados.
- Verificar access/refresh y `/api/dashboard`.
- Confirmar que la cuenta tenga perfil/meta.
- Revisar zona horaria.

### “Funciona en emulador, pero no en celular”

Es el caso esperado con la configuración actual: `10.0.2.2` sólo existe para el emulador. Reemplazar por IP LAN/URL pública, recompilar y revisar firewall.

### “El celular no puede acceder a localhost”

En el celular, `localhost` es el propio celular. Tampoco debe usarse `127.0.0.1`. Debe usarse la IP del PC o una URL pública.

## 18. Resultado final obligatorio

```text
ESTADO GENERAL: Parcialmente terminada; prototipo debug avanzado, backend y base funcionales, no lista aún para producción/celular sin configuración.
PORCENTAJE APROXIMADO COMPLETADO: 85 %
¿EL BACKEND COMPILA?: Sí, verificado con typecheck y build.
¿EL BACKEND INICIA?: Sí, verificado en puerto 3000 con /health HTTP 200.
¿ANDROID COMPILA?: Sí, debug y release verificadas.
¿SE GENERÓ UNA APK?: Sí, APK debug y APK release sin firma.
RUTA EXACTA DE LA APK: C:\Users\Usuario\Desktop\REPO\Nutri\android-app\app\build\outputs\apk\debug\app-debug.apk
¿SE PUEDE INSTALAR?: No se verificó en un dispositivo; el formato y la firma debug son válidos.
¿FUNCIONA EN UN CELULAR REAL?: No se pudo verificar. La URL actual 10.0.2.2 no funcionará en un celular físico.
¿NECESITA BACKEND?: Sí.
¿NECESITA BASE DE DATOS?: Sí, MySQL.
¿NECESITA OPENAI_API_KEY?: Sí para análisis y consultas con IA; no para las pruebas automatizadas ni funciones no-IA.
PRINCIPAL PROBLEMA ACTUAL: Falta un entorno externo estable y una URL accesible/HTTPS; no hubo prueba física ni OpenAI real.
SIGUIENTE PASO RECOMENDADO: Configurar .env/MySQL/backend, cambiar API_BASE_URL a una dirección accesible y ejecutar el checklist completo en un celular.
```
