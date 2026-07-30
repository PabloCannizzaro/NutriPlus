# M-Team Nutri

Aplicación Android de seguimiento nutricional con backend propio, PostgreSQL y
análisis mediante OpenAI. La aplicación móvil nunca se conecta directamente a
Supabase ni a OpenAI.

```text
Android ──HTTPS──> Express/TypeScript en Render
                         ├──DATABASE_URL──> PostgreSQL en Supabase
                         └────────────────> OpenAI Responses API
```

## Despliegue gratuito

### Paso 1: crear PostgreSQL en Supabase

[![Crear base en Supabase](https://img.shields.io/badge/Crear_base_en-Supabase-3ECF8E?logo=supabase&logoColor=white)](https://database.new)

Este botón abre la pantalla oficial de Supabase. No crea ni modifica una base
sin que el usuario inicie sesión y autorice el proyecto.

1. Crear un proyecto gratuito y elegir una contraseña segura.
2. Esperar hasta que el proyecto esté listo.
3. Abrir **Connect**.
4. Seleccionar **Session Pooler**.
5. Copiar la cadena PostgreSQL completa.
6. Guardarla después en Render con el nombre `DATABASE_URL`.

Para Render debe usarse la cadena **Session Pooler**, no una URL de la API de
Supabase. Android no necesita la URL ni las claves públicas de Supabase.

### Paso 2: aplicar migraciones

[![Aplicar migraciones a Supabase](https://img.shields.io/badge/Aplicar_migraciones-GitHub_Actions-2088FF?logo=githubactions&logoColor=white)](https://github.com/PabloCannizzaro/Nutri/actions/workflows/deploy-supabase.yml)

Antes de ejecutar manualmente **Aplicar migraciones a Supabase** desde la
pestaña Actions del repositorio, crear estos secretos en
**Settings → Secrets and variables → Actions**:

- `SUPABASE_ACCESS_TOKEN`
- `SUPABASE_PROJECT_REF`
- `SUPABASE_DB_PASSWORD`

El workflow no funciona sin esos datos y falla con un mensaje explícito si
falta alguno. Vincula el proyecto y ejecuta `supabase db push`; la opción
manual permite incluir `supabase/seed.sql`.

También puede hacerse localmente:

```powershell
.\scripts\setup-supabase.ps1
```

```bash
./scripts/setup-supabase.sh
```

Los scripts comprueban Supabase CLI, autentican cuando corresponde, vinculan el
proyecto y preguntan si deben aplicar la semilla. No almacenan tokens,
contraseñas ni conexiones en el repositorio.

### Paso 3: desplegar el backend

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2FPabloCannizzaro%2FNutri)

El botón usa el mecanismo oficial de Blueprint de Render, apunta al remoto
`https://github.com/PabloCannizzaro/Nutri`, y lee `render.yaml`. Render puede
pedir autorización para acceder al repositorio.

El Blueprint:

- crea un servicio web Node.js con plan `free`;
- compila desde `backend`;
- genera de forma segura ambos secretos JWT;
- solicita sólo `DATABASE_URL`, `OPENAI_API_KEY` y `OPENAI_MODEL`;
- ejecuta el migrador/semilla compilado e idempotente al iniciar;
- inicia Express en `0.0.0.0:$PORT`;
- configura `/health`;
- desactiva auto deploy para copias creadas desde el botón.

No se usa `preDeployCommand`, de modo que el flujo no depende de una función de
planes pagos.

### Paso 4: colocar la URL de Render en Android

Render entregará una URL similar a `https://nombre-elegido.onrender.com`.
No se incluye una URL inventada en el proyecto.

Definirla con `/` final:

```powershell
cd android-app
$env:API_BASE_URL_DEBUG="https://URL-REAL-DE-RENDER/"
$env:API_BASE_URL_RELEASE="https://URL-REAL-DE-RENDER/"
```

También pueden usarse propiedades de Gradle:

```powershell
.\gradlew.bat -PAPI_BASE_URL_DEBUG=https://URL-REAL-DE-RENDER/ assembleDebug
```

Prioridad: propiedad Gradle, variable de entorno y finalmente el valor local
predeterminado. Debug admite `http://10.0.2.2:3000/`, una IP LAN o HTTPS.
Release rechaza cualquier URL que no empiece con `https://`. Ambas URLs deben
terminar en `/` para Retrofit.

### Paso 5: generar la APK

Sólo después de configurar la URL real:

```powershell
cd android-app
.\gradlew.bat clean
.\gradlew.bat testDebugUnitTest lintDebug assembleDebug
```

Resultado:

```text
android-app/app/build/outputs/apk/debug/app-debug.apk
```

No debe generarse ni distribuirse una release final usando el dominio
`.invalid` predeterminado.

### Datos manuales obligatorios

| Dato | Dónde obtenerlo | Dónde colocarlo |
|---|---|---|
| `DATABASE_URL` | Supabase → Connect → Session Pooler | Render |
| `OPENAI_API_KEY` | Proyecto API de OpenAI | Render |
| `OPENAI_MODEL` | Modelo habilitado para el proyecto de OpenAI | Render |
| URL de Render | Dashboard de Render | `API_BASE_URL_DEBUG`/`API_BASE_URL_RELEASE` de Android |

## Límites reales de los planes gratuitos

- Render puede suspender el servicio inactivo; la primera petición al
  despertarlo puede tardar.
- Los planes, cuotas, horas y políticas pueden cambiar. Revisar los paneles y
  documentación vigentes antes de publicar.
- Supabase gratuito tiene límites de almacenamiento, cómputo, conexiones y
  actividad.
- El workflow necesita autorización y secretos del propietario.
- OpenAI no forma parte del plan gratuito de Render o Supabase y puede generar
  costos.
- Ningún servicio se considera desplegado hasta obtener una URL y verificarlo.
- Release Android exige HTTPS.

## Desarrollo local con PostgreSQL

Requisitos:

- Node.js 22 o posterior.
- PostgreSQL 15 o posterior, o Docker.
- JDK 17 y Android SDK para compilar Android.
- Supabase CLI sólo para el flujo local/remoto de Supabase.

Iniciar PostgreSQL:

```bash
docker compose up -d postgres
```

Copiar la configuración:

```bash
cp .env.example .env
```

PowerShell:

```powershell
Copy-Item .env.example .env
```

Los valores de Docker Compose coinciden con la conexión ficticia de
`.env.example`. No deben reutilizarse en producción.

Preparar y ejecutar:

```bash
cd backend
npm ci
npm run db:setup
npm run dev
```

`db:setup`:

1. comprueba la conexión;
2. toma un bloqueo asesor de PostgreSQL;
3. aplica sólo migraciones pendientes;
4. registra cada archivo;
5. aplica una semilla idempotente;
6. falla sin imprimir `DATABASE_URL`.

Comandos individuales:

```bash
npm run db:migrate
npm run db:seed
npm run db:verify
```

La fuente canónica de datos es:

```text
supabase/
├── config.toml
├── migrations/
│   ├── 202607300001_initial_schema.sql
│   └── 202607300002_compliance_rules.sql
└── seed.sql
```

Supabase local aplica migraciones y semilla con:

```bash
supabase start
supabase db reset
```

Un proyecto remoto vinculado recibe pendientes con:

```bash
supabase db push --linked --include-seed
```

No ejecutar `db reset --linked` sobre producción: elimina datos.

## Variables del backend

La plantilla completa está en `.env.example`. Las principales son:

- `DATABASE_URL`: conexión PostgreSQL completa.
- `DB_POOL_MAX`: máximo de conexiones.
- `DB_SSL`: `false` en Docker local; `true` en Supabase/Render.
- `JWT_ACCESS_SECRET` y `JWT_REFRESH_SECRET`: diferentes y largos.
- `OPENAI_API_KEY` y `OPENAI_MODEL`: sólo en backend.
- `APP_ORIGIN`, `TRUST_PROXY`, tiempos, imágenes y reglas nutricionales.

En producción se fuerza TLS de PostgreSQL con verificación del certificado. El
proyecto no desactiva `NODE_TLS_REJECT_UNAUTHORIZED`.

## Pruebas

Backend sin integración:

```bash
cd backend
npm ci
npm run typecheck
npm run build
npm test
npm audit --omit=dev --audit-level=high
```

Con PostgreSQL real:

```bash
npm run db:migrate
npm run db:seed
RUN_DB_INTEGRATION=true npm test
```

En PowerShell:

```powershell
$env:RUN_DB_INTEGRATION="true"
npm test
```

OpenAI se sustituye por un mock durante las pruebas; no se hacen llamadas
facturables.

## Verificar un despliegue

Definir temporalmente la misma `DATABASE_URL` que usa el backend, sin escribirla
en archivos:

```powershell
$env:DATABASE_URL="cadena Session Pooler"
.\scripts\verify-deployment.ps1 -BackendUrl "https://URL-REAL-DE-RENDER"
```

```bash
DATABASE_URL='cadena Session Pooler' \
  ./scripts/verify-deployment.sh 'https://URL-REAL-DE-RENDER'
```

Los scripts comprueban:

- `/health` devuelve 200;
- un endpoint protegido devuelve 401 sin token;
- PostgreSQL responde;
- las migraciones están registradas;
- existen las tres reglas iniciales;
- las respuestas públicas no contienen patrones de secretos.

El registro de prueba es opcional y crea datos:

```powershell
.\scripts\verify-deployment.ps1 -BackendUrl "https://URL-REAL-DE-RENDER" -TestRegistration
```

## Logs y mantenimiento

- Render: servicio → **Logs**.
- GitHub: Actions → workflow → ejecución.
- Supabase: proyecto → **Logs**.
- Health: abrir `https://URL-REAL-DE-RENDER/health`.
- Repetir migraciones: ejecutar nuevamente el workflow o
  `supabase db push`; sólo se aplican pendientes.
- Reinicio Render: `npm run db:setup` es idempotente y usa bloqueo asesor.

Nunca copiar a incidencias o logs:

- cadenas `DATABASE_URL`;
- contraseñas;
- tokens JWT;
- `OPENAI_API_KEY`;
- cuerpos de imágenes.

## Errores frecuentes

### Render no inicia

Revisar que `DATABASE_URL` sea la cadena **Session Pooler**, `DB_SSL=true` y que
los tres valores solicitados por el Blueprint estén definidos. El inicio falla
claramente si la base o una migración no responde.

### Supabase CLI no conecta

Ejecutar `supabase login`, comprobar el project ref y volver a
`supabase link`. En CI verificar los tres secretos requeridos.

### La aplicación funciona en emulador, pero no en celular

`10.0.2.2` sólo representa el host desde el emulador. Usar una IP LAN para
debug o la URL HTTPS real de Render y recompilar.

### Retrofit rechaza la URL

La URL debe terminar en `/`. Release además exige `https://`.

### La IA no responde

Comprobar `OPENAI_API_KEY`, `OPENAI_MODEL`, permisos, saldo y logs del backend.
Android nunca debe recibir esa clave.

### Render tarda en responder

Puede ser el despertar del servicio gratuito. Esperar y revisar `/health` y los
logs antes de asumir un fallo de Android.

## Arquitectura y seguridad

- Android: Kotlin, Jetpack Compose, CameraX, Retrofit, DataStore, Keystore y
  BiometricPrompt.
- Backend: Express, TypeScript estricto, Zod, JWT, `pg` y OpenAI Responses API.
- Datos: PostgreSQL con UUID, `BOOLEAN`, `DATE`, `TIMESTAMPTZ`, `JSONB`,
  restricciones, índices y transacciones.
- Los recursos privados siempre filtran por el `userId` del access token.
- Los refresh tokens se almacenan sólo como hash y rotan.
- Borradores/consultas permanecen separados de comidas confirmadas.

Más información:

- [Arquitectura](docs/architecture.md)
- [API REST](docs/api.md)
- [Seguridad](docs/security.md)
- [Cálculos](docs/nutrition-calculations.md)
- [Retención de imágenes](docs/image-retention.md)
- [Pruebas](docs/testing.md)
- [MySQL histórico, sólo auditoría](docs/legacy-mysql/README.md)

Las estimaciones nutricionales son orientativas y no reemplazan una evaluación
médica o nutricional profesional.
