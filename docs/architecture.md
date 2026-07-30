# Arquitectura

## Componentes

```text
┌───────────────────────────────────────┐
│ Android                               │
│ Compose → ViewModel → Repository      │
│ CameraX / Retrofit / DataStore        │
│ Keystore + BiometricPrompt            │
└───────────────────┬───────────────────┘
                    │ HTTPS + JWT
┌───────────────────▼───────────────────┐
│ Express / TypeScript                  │
│ rutas → Zod → servicios → repositorios│
│ errores, rate limits y jobs           │
└──────────────┬──────────────┬─────────┘
               │              │
┌──────────────▼───────┐  ┌───▼──────────────┐
│ PostgreSQL/Supabase  │  │ OpenAI Responses │
│ datos por user_id    │  │ imagen + esquema │
│ FK, CHECK, índices   │  │ estricto         │
└──────────────────────┘  └──────────────────┘
```

## Android

La aplicación es una actividad Compose con estados de sesión:

- `Initializing`: se lee DataStore.
- `LoggedOut`: registro/login.
- `Locked`: existe una sesión cifrada protegida con biometría.
- `Authenticated`: navegación principal.

Cada función posee pantalla y ViewModel: autenticación, panel, perfil, cámara, borradores, detalle de comida, consultas e informes. Los ViewModels exponen `StateFlow`; las pantallas representan carga, datos, vacío y error sin bloquear el hilo principal.

`ApiClient` agrega el access token. Ante 401, un `Authenticator` serializado por mutex rota el refresh token y repite una sola vez. Si falla, elimina la sesión local.

## Backend

La API separa:

- rutas Express y carga multipart;
- esquemas Zod;
- servicios de negocio;
- consultas PostgreSQL parametrizadas;
- integración OpenAI;
- almacenamiento temporal;
- cierre diario por zona horaria.

El middleware JWT construye `{userId, sessionId}`. Los servicios nunca aceptan un `userId` enviado por el cliente y todas las consultas de recursos incluyen propietario.

Las operaciones compuestas utilizan transacciones PostgreSQL:

- alta de usuario y entidades iniciales;
- cambio de objetivo e historial;
- registro de peso y actualización de peso actual;
- creación/edición de borradores;
- confirmación, edición y eliminación de comidas;
- recálculo de resumen y racha.

## Datos

Las 19 entidades están en `supabase/migrations`. El mismo esquema es consumido
por Supabase CLI y por el migrador del backend. Los objetivos efectivos se
copian a `daily_targets`, por lo que cambiar el objetivo hoy no altera días
históricos.

El pool `pg` usa `DATABASE_URL`, TLS verificado en producción, límites de
conexión y liberación de clientes en `finally`. El arranque de Render aplica
migraciones pendientes bajo un bloqueo asesor PostgreSQL.

Los borradores y consultas están separados de `meals`. Sólo `meals` participa en agregados, cumplimiento, rachas e informes.

## Cierre diario

El job horario calcula “ayer” en la zona horaria de cada perfil, evalúa reglas y limpia borradores/imágenes vencidos. Los informes también recalculan el rango consultado para reparar cierres omitidos durante una interrupción.

## Dependencias externas

Android no conoce `OPENAI_API_KEY`. El backend usa Responses API con:

- imagen como data URL;
- `safety_identifier` derivado, no reversible;
- salida analítica parseada mediante esquema;
- validación adicional de coherencia de totales;
- máximo de un reintento controlado.

Las pruebas sustituyen la interfaz `NutritionAi`; nunca realizan llamadas reales.
