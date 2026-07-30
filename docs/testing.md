# Pruebas y verificación

## Backend rápido

```bash
cd backend
npm ci
npm run quality
```

Incluye typecheck, pruebas unitarias y build. Las pruebas cubren:

- health, autenticación requerida y validación;
- cálculo para los tres objetivos y límites saludables;
- JSON Schema/Zod de Gemini, rangos de confianza y coherencia de totales;
- armado multimodal con texto antes de imagen y MIME permitido;
- configuración del modelo, ausencia de clave, timeout, 429, 5xx, bloqueo,
  respuesta vacía/inválida y límite de un reintento;
- logs sin claves, contenido ni base64;
- suma/recalculo de alimentos;
- rachas consecutivas, cortes y rachas antiguas.

## Integración PostgreSQL

Prepará una base descartable y aplicá:

```bash
cd backend
npm run db:migrate
npm run db:seed
RUN_DB_INTEGRATION=true npm test
```

Variables necesarias: `DATABASE_URL` y `DB_SSL`. La suite usa correos únicos y
no borra datos existentes; se recomienda una base PostgreSQL dedicada.

El recorrido cubre registro, login, refresh, acceso no autorizado, perfil, ejercicio, recomendación, confirmación de cambio de meta, pesos históricos, creación/edición/confirmación/descarte de borradores, edición/eliminación de comidas, recálculo, consulta sin macros, informes, racha y aislamiento entre dos usuarios.

`NutritionAi` se reemplaza por un mock en memoria. No se lee una clave real ni
se llama a Gemini. El smoke test real está separado, requiere autorización
explícita mediante `RUN_GEMINI_SMOKE_TEST=true` y nunca se ejecuta en CI.

## Android

```bash
cd android-app
./gradlew testDebugUnitTest lintDebug assembleDebug
```

En Windows usá `.\gradlew.bat`. Las pruebas JVM verifican el catálogo exacto de objetivos y el recálculo de macros del borrador.

## Verificación manual recomendada

Con backend y emulador:

1. registrar e iniciar sesión;
2. completar perfil, ejercicio y objetivo;
3. activar biometría, cerrar/reabrir y desbloquear;
4. negar/otorgar cámara y tomar una foto;
5. editar y descartar un borrador; verificar panel intacto;
6. repetir y confirmar; verificar panel e historial;
7. editar fecha/macros y eliminar;
8. enviar consulta de texto y foto; verificar panel intacto;
9. registrar dos pesos y abrir informes;
10. desconectar red y verificar mensajes recuperables;
11. dejar expirar/revocar una sesión y verificar retorno a login.

La cámara y BiometricPrompt dependen de hardware/servicios Android y deben probarse en emulador configurado o dispositivo real.

## CI

`.github/workflows/ci.yml` ejecuta:

- backend con servicio PostgreSQL 15, migraciones, semillas, suite completa y build;
- Android con JDK 17, unit tests, lint y APK debug.
