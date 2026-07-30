# Informe de migración PostgreSQL, Supabase y Render

> **DOCUMENTO HISTÓRICO PARA LA CAPA DE IA:** las referencias a OpenAI
> describen el estado durante esta migración de datos; no son configuración ni
> instrucciones vigentes. Consultar `INFORME_MIGRACION_OPENAI_A_GEMINI.md`.

Fecha: 30 de julio de 2026  
Repositorio: `C:\Users\Usuario\Desktop\REPO\Nutri`  
Remoto detectado: `https://github.com/PabloCannizzaro/Nutri`

## 1. Resultado

La migración del código activo de M-Team Nutri desde MySQL a PostgreSQL está
completada y verificada localmente con una instancia PostgreSQL 17.10 real.

Quedó preparada esta arquitectura:

```text
Android
   │ HTTPS
   ▼
Backend Express/TypeScript en Render
   ├── DATABASE_URL ──► PostgreSQL en Supabase
   └─────────────────► OpenAI Responses API
```

Android no contiene conexión a Supabase ni clave de OpenAI. Sus únicas
peticiones se dirigen al backend.

Estado externo real:

- Supabase no está conectado porque no se proporcionaron credenciales.
- Render no está desplegado porque todavía no se autorizó el Blueprint.
- No existe una URL pública comprobada.
- No se generó una APK release final porque todavía no existe la URL real de
  Render.
- Sí se generó una APK debug de verificación, apuntando al backend local
  predeterminado.

## 2. Diagnóstico inicial

Antes de modificar archivos se confirmó:

- dependencia `mysql2` y pool `mysql2/promise`;
- configuración mediante `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`,
  `DB_PASSWORD` y `DB_CONNECTION_LIMIT`;
- 19 tablas MySQL distribuidas en dos migraciones;
- semilla con `ON DUPLICATE KEY UPDATE`;
- consultas con placeholders nombrados de MySQL;
- transacciones InnoDB;
- uso de `affectedRows`, códigos `ER_DUP_ENTRY`, `DATE_SUB` y
  `CURRENT_TIMESTAMP(3)`;
- pruebas de integración dependientes de MySQL;
- CI y Docker Compose con MySQL 8.4;
- URL Android única y fija: `http://10.0.2.2:3000/`;
- ausencia de `render.yaml`, carpeta `supabase/`, workflow remoto y scripts de
  preparación solicitados.

Riesgos identificados:

- conversión de `NUMERIC`/`BIGINT` de PostgreSQL;
- diferencias de `DATE`, `TIMESTAMPTZ` y zona horaria;
- upserts con `ON CONFLICT`;
- concurrencia de migraciones durante inicios simultáneos;
- liberación de clientes y rollback;
- verificación TLS de Supabase;
- URL HTTPS obligatoria en Android release;
- imposibilidad de afirmar despliegues sin credenciales externas.

## 3. Archivos modificados

### Backend

- `backend/package.json`
- `backend/package-lock.json`
- `backend/src/config/env.ts`
- `backend/src/db/pool.ts`
- `backend/src/db/migrate.ts`
- `backend/src/db/seed.ts`
- `backend/src/db/setup.ts`
- `backend/src/db/verify.ts`
- `backend/src/server.ts`
- `backend/src/modules/auth/auth.repository.ts`
- `backend/src/modules/auth/auth.service.ts`
- `backend/src/modules/user/user.service.ts`
- `backend/src/modules/dashboard/dashboard.service.ts`
- `backend/src/modules/meals/meals.service.ts`
- `backend/src/modules/consultations/consultations.service.ts`
- `backend/src/modules/reports/daily.service.ts`
- `backend/src/modules/reports/reports.service.ts`
- `backend/src/jobs/daily-close.ts`
- `backend/src/integration/api.integration.test.ts`
- `backend/src/modules/reports/daily.service.test.ts`

### PostgreSQL y Supabase

- `supabase/config.toml`
- `supabase/migrations/202607300001_initial_schema.sql`
- `supabase/migrations/202607300002_compliance_rules.sql`
- `supabase/seed.sql`
- `database/README.md`

### Infraestructura y automatización

- `.env.example`
- `docker-compose.yml`
- `render.yaml`
- `.github/workflows/ci.yml`
- `.github/workflows/deploy-supabase.yml`
- `scripts/setup-supabase.ps1`
- `scripts/setup-supabase.sh`
- `scripts/verify-deployment.ps1`
- `scripts/verify-deployment.sh`
- `.gitignore`

### Android y documentación

- `android-app/app/build.gradle.kts`
- `README.md`
- `docs/architecture.md`
- `docs/testing.md`
- `docs/security.md`
- `INFORME_ESTADO_M_TEAM_NUTRI.md`, marcado como histórico.

### Copia histórica

La implementación retirada se conservó exclusivamente para auditoría:

```text
docs/legacy-mysql/
├── README.md
├── create_database.sql
├── schema.sql
├── migrations/
│   ├── 001_initial_schema.sql
│   └── 002_compliance_rules.sql
└── seeds/
    └── 001_minimum_data.sql
```

Ningún archivo activo carga esa carpeta.

## 4. Cambios de MySQL a PostgreSQL

### Dependencias

- Eliminado: `mysql2`.
- Agregado: `pg` 8.16.3.
- Agregado: `@types/pg` 8.15.5.
- TypeScript continúa en modo estricto.
- No se agregó ORM.

### Pool

`backend/src/db/pool.ts` ahora:

- crea `pg.Pool` desde `DATABASE_URL`;
- limita conexiones con `DB_POOL_MAX`;
- configura espera de conexión e inactividad;
- convierte `NUMERIC` y `BIGINT` acotados a números;
- registra errores del pool sin imprimir la URL;
- usa SSL en producción o cuando `DB_SSL=true`;
- conserva `rejectUnauthorized: true`;
- no modifica `NODE_TLS_REJECT_UNAUTHORIZED`;
- ofrece comprobación de conexión;
- cierra el pool limpiamente;
- libera siempre el cliente de una transacción dentro de `finally`.

### Transacciones

Todas las operaciones compuestas usan:

```text
BEGIN
COMMIT
ROLLBACK
release() en finally
```

Se agregó una prueba que inserta dentro de una transacción, provoca un error y
confirma que la fila no existe.

### Errores y filas afectadas

- `ER_DUP_ENTRY` se reemplazó por SQLSTATE PostgreSQL `23505`.
- `affectedRows` se reemplazó por `rowCount`.
- No había usos de `insertId`: la aplicación ya genera UUID con
  `crypto.randomUUID()`, por lo que no necesita IDs autoincrementales.

## 5. Consultas convertidas

Se auditaron 77 llamadas a los helpers SQL en:

- autenticación;
- sesiones y refresh tokens;
- perfil;
- ejercicio;
- objetivos e historial;
- pesos;
- dashboard;
- borradores;
- comidas;
- consultas;
- informes;
- rachas;
- cierre diario;
- limpieza de imágenes;
- pruebas de integración.

Cambios:

- placeholders MySQL nombrados convertidos a `$1`, `$2`, etc.;
- filtros dinámicos generan índices posicionales seguros;
- límites y offsets se parametrizan;
- `DATE_SUB` se reemplazó por aritmética `DATE`/`INTERVAL`;
- `ON DUPLICATE KEY UPDATE` se reemplazó por `ON CONFLICT`;
- `CURRENT_TIMESTAMP(3)` se reemplazó por `CURRENT_TIMESTAMP`;
- booleans numéricos se reemplazaron por `BOOLEAN`;
- JSON se guarda como `JSONB`;
- bloqueos de fila conservan `FOR UPDATE`;
- todas las consultas privadas mantienen el filtro de propietario.

No quedaron imports de `mysql2`, placeholders nombrados MySQL ni helpers
incompatibles en el código activo.

## 6. Migraciones PostgreSQL

### Entidades

Se verificaron exactamente las 19 tablas requeridas:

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

### Tipos y comportamiento

- UUID para identificadores.
- `BOOLEAN` para flags.
- `DATE` para días nutricionales y vigencias.
- `TIMESTAMPTZ` para instantes.
- `NUMERIC` para pesos y macros.
- `JSONB` para preguntas y advertencias.
- `CHECK`, `UNIQUE`, índices y claves foráneas.
- cascadas conservadas.
- función/trigger `set_updated_at` para reemplazar
  `ON UPDATE CURRENT_TIMESTAMP`.

### Semilla

`supabase/seed.sql` contiene únicamente las tres reglas de cumplimiento:

- definición;
- mantener peso;
- bajar gradualmente.

Usa `ON CONFLICT` y no contiene usuarios, correos, contraseñas, tokens ni datos
personales.

## 7. Migrador propio

Comandos disponibles:

```bash
npm run db:migrate
npm run db:seed
npm run db:setup
npm run db:verify
```

El migrador:

- comprueba PostgreSQL;
- toma un bloqueo asesor;
- crea/consulta `schema_migrations`;
- ordena migraciones;
- aplica sólo pendientes;
- ejecuta cada migración en una transacción;
- registra la versión;
- revierte y devuelve código no cero ante error;
- no borra datos;
- no imprime `DATABASE_URL`.

La semilla:

- usa un bloqueo asesor diferente;
- registra `seed:supabase/seed.sql`;
- no se repite;
- mantiene además un `ON CONFLICT` seguro.

En Render se ejecuta el archivo compilado:

```text
node dist/db/setup.js && npm start
```

No depende de `tsx` durante runtime.

## 8. Fechas y zonas horarias

La lógica de días nutricionales no fue alterada.

- Instantes: `TIMESTAMPTZ`.
- Día del usuario: `DATE`.
- Zona predeterminada: `America/Argentina/Buenos_Aires`.
- Cálculos: Luxon convierte el inicio/fin local a UTC.
- Objetivos: vigencias inclusivas mediante `effective_from/effective_to`.
- Informes: rangos local→UTC.
- Rachas: operan sobre fechas nutricionales, no sobre timestamps del servidor.

Prueba agregada:

- `2026-07-30T02:59:59.999Z` corresponde al 29 de julio en Argentina.
- `2026-07-30T03:00:00.000Z` corresponde al 30 de julio.
- el mismo primer instante todavía pertenece al 30 de julio en UTC.

## 9. Desarrollo local

Docker Compose ahora ofrece:

```bash
docker compose up -d postgres
```

Imagen:

```text
postgres:15.18-alpine
```

El entorno local usa credenciales deliberadamente ficticias y compatibles con
`.env.example`.

Durante la auditoría no había Docker. Para no omitir la prueba real se descargó
PostgreSQL 17.10 oficial dentro de `.tooling`, se inició una instancia aislada
en `127.0.0.1:35432` y se ejecutó toda la integración allí.

Supabase CLI 2.110.0 leyó `supabase/config.toml` correctamente. El comando
`supabase status` llegó hasta la comprobación de contenedores y se detuvo con
“docker: command not found”. Por eso no se ejecutó `supabase db reset` local.
El mismo SQL sí fue aplicado y probado contra PostgreSQL real.

## 10. GitHub Actions

### CI

`.github/workflows/ci.yml`:

1. instala dependencias;
2. inicia PostgreSQL 15.18;
3. espera mediante `pg_isready`;
4. aplica migraciones;
5. aplica semilla;
6. ejecuta typecheck;
7. compila backend;
8. ejecuta las pruebas completas con integración;
9. compila/testea/lintea Android;
10. publica la APK debug como artefacto.

Usa únicamente credenciales ficticias del job.

### Workflow manual de Supabase

`.github/workflows/deploy-supabase.yml` usa `workflow_dispatch`, instala
Supabase CLI, valida los tres secretos, vincula el proyecto y ejecuta:

```bash
supabase db push --linked
```

o:

```bash
supabase db push --linked --include-seed
```

Secretos necesarios:

- `SUPABASE_ACCESS_TOKEN`
- `SUPABASE_PROJECT_REF`
- `SUPABASE_DB_PASSWORD`

No se guardan ni muestran sus valores.

## 11. Render

`render.yaml` fue validado como YAML e incluye:

- `type: web`;
- `runtime: node`;
- `plan: free`;
- `region: ohio`;
- `rootDir: backend`;
- instalación reproducible y build TypeScript;
- poda de dependencias de desarrollo;
- migrador compilado en el inicio;
- `/health`;
- `autoDeploy: false`;
- `PORT` leído por Render;
- servidor ligado a `0.0.0.0`.

Render genera:

- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`

Render solicita manualmente:

- `DATABASE_URL`
- `OPENAI_API_KEY`
- `OPENAI_MODEL`

No se crea una base Render Postgres. `DATABASE_URL` debe ser el **Session
Pooler** de Supabase.

No se usa `preDeployCommand`.

## 12. Botones

### Render

El README usa la imagen y URL oficiales:

```text
https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2FPabloCannizzaro%2FNutri
```

Apunta al remoto real detectado. Una vez que estos cambios se publiquen, abrirá
la creación del Blueprint y solicitará los tres valores manuales.

No fue pulsado ni autorizado durante esta tarea. Render no está desplegado.

### Supabase

El botón **Crear base en Supabase** abre:

```text
https://database.new
```

No se presenta como aprovisionamiento automático.

El botón **Aplicar migraciones a Supabase** abre:

```text
https://github.com/PabloCannizzaro/Nutri/actions/workflows/deploy-supabase.yml
```

Funcionará después de publicar el workflow y configurar los tres secretos.

## 13. Android

Variables admitidas:

```text
API_BASE_URL_DEBUG
API_BASE_URL_RELEASE
```

Pueden definirse como propiedades Gradle o variables de entorno.

- Debug conserva `http://10.0.2.2:3000/` como valor local predeterminado.
- Release usa un dominio reservado `.invalid` hasta recibir la URL real.
- Release falla en configuración si la URL no usa HTTPS.
- Ambas variantes fallan si falta `/` al final.

Se comprobó explícitamente que una URL HTTP en
`API_BASE_URL_RELEASE` hace fallar Gradle con:

```text
API_BASE_URL_RELEASE debe usar HTTPS
```

## 14. Pruebas ejecutadas

### Backend obligatorio

| Comando | Resultado |
|---|---|
| `npm ci` | Correcto: 216 paquetes instalados, 0 vulnerabilidades |
| `npm run typecheck` | Correcto, 0 errores |
| `npm run build` | Correcto |
| `npm test` | 14 pasadas, 11 de integración omitidas |
| `RUN_DB_INTEGRATION=true npm test` | 25/25 pasadas |
| `npm audit --omit=dev --audit-level=high` | 0 vulnerabilidades |

Las 25 pruebas cubren:

- migraciones y las 19 tablas;
- semilla;
- rollback;
- registro;
- login;
- refresh;
- perfil;
- altura;
- pesos e historial;
- ejercicio;
- objetivos;
- borradores;
- confirmación y descarte;
- modificación y eliminación;
- consultas separadas;
- informes;
- rachas;
- cambio de día Argentina/UTC;
- aislamiento entre dos usuarios.

OpenAI permaneció simulado. No hubo llamadas facturables.

### Idempotencia

Se ejecutó:

```bash
npm run db:migrate
npm run db:seed
npm run db:migrate
npm run db:seed
```

Resultado de ambas vueltas:

```text
Migraciones al día.
Semillas al día.
```

Estado PostgreSQL:

```text
Versión: 17.10
Tablas públicas: 19
Reglas sembradas: 3
Versiones registradas: 2 migraciones + 1 semilla
```

### Backend compilado y scripts

Se inició el backend compilado temporalmente y
`scripts/verify-deployment.ps1` confirmó:

```text
/health: HTTP 200
Endpoint protegido sin token: HTTP 401
PostgreSQL conectado; migraciones y semilla verificadas.
Despliegue verificado sin mostrar secretos.
```

Esto verifica el comportamiento local del script, no un despliegue Render.

### Android obligatorio

La primera invocación encontró Java 8 en el `PATH` y Gradle la rechazó antes de
compilar. Se fijó el JDK 17 disponible y se repitió:

```powershell
.\gradlew.bat --no-daemon clean
.\gradlew.bat --no-daemon testDebugUnitTest lintDebug assembleDebug
```

Resultado:

- build correcto;
- 3/3 pruebas JVM;
- 0 errores lint;
- 13 advertencias no bloqueantes;
- APK debug generada.

### Validaciones adicionales

- YAML de Render y ambos workflows: válido.
- scripts PowerShell: sintaxis válida.
- scripts Bash: sintaxis válida con Git Bash.
- Supabase CLI: versión 2.110.0 y flags `--linked`/`--include-seed`
  confirmados.
- dependencias: `pg@8.16.3` presente, `mysql2` ausente.
- búsqueda de secretos: sin claves API ni claves privadas reales.
- búsqueda MySQL activa: 0 coincidencias.
- README: tres botones y enlaces reales verificados.
- Blueprint: secretos generados/solicitados correctamente.

## 15. APK

APK debug de verificación:

```text
C:\Users\Usuario\Desktop\REPO\Nutri\android-app\app\build\outputs\apk\debug\app-debug.apk
```

Datos:

```text
Tamaño: 25.666.669 bytes
Generada: 2026-07-30 15:17:02
SHA-256: 5BA4DB178EAD6BDEFD9FAF799E7EEA35832D678EC801A0C561A3D0ADA1F2AB88
```

Esta APK usa el backend local de emulador porque todavía no se conoce la URL de
Render. No es la APK final solicitada para distribución.

## 16. Pasos manuales obligatorios

1. Publicar estos cambios en el remoto GitHub.
2. Crear/abrir un proyecto Supabase.
3. Guardar de forma segura la contraseña elegida.
4. Obtener project ref y access token para GitHub Actions.
5. Configurar los tres secretos del workflow.
6. Ejecutar **Aplicar migraciones a Supabase**.
7. Copiar la cadena **Session Pooler**.
8. Abrir **Deploy to Render** y autorizar el repositorio.
9. Ingresar `DATABASE_URL`, `OPENAI_API_KEY` y `OPENAI_MODEL`.
10. Esperar el build y comprobar `/health`.
11. Ejecutar los scripts de verificación contra la URL pública.
12. Definir esa URL como `API_BASE_URL_DEBUG` y
    `API_BASE_URL_RELEASE`.
13. Recompilar Android.
14. Probar la APK en un celular.
15. Configurar firma release antes de distribuir.

## 17. Variables que debe configurar el usuario

| Variable/dato | Origen | Destino |
|---|---|---|
| `DATABASE_URL` | Supabase Connect → Session Pooler | Render |
| `OPENAI_API_KEY` | Proyecto API OpenAI | Render |
| `OPENAI_MODEL` | Modelo habilitado | Render |
| `SUPABASE_ACCESS_TOKEN` | Cuenta Supabase | GitHub Actions secret |
| `SUPABASE_PROJECT_REF` | URL/configuración del proyecto | GitHub Actions secret |
| `SUPABASE_DB_PASSWORD` | Contraseña elegida al crear proyecto | GitHub Actions secret |
| URL HTTPS de Render | Dashboard Render | Android |

Los JWT no requieren intervención: Render los genera.

## 18. Problemas pendientes reales

### Bloqueantes externos

- Cambios todavía no publicados en GitHub.
- Supabase sin crear/vincular.
- Migraciones remotas no ejecutadas.
- Render sin autorizar/desplegar.
- OpenAI sin credenciales verificadas.
- URL HTTPS real desconocida.

### Validación de producto

- No se instaló la nueva APK en un dispositivo.
- No se probó cámara/biometría con este backend migrado.
- No se realizó una llamada real a OpenAI.
- No se generó ni firmó una release final.

### Entorno local

- Docker/Podman no está instalado; por ello no se ejecutó
  `supabase db reset`.
- Java 8 aparece primero en `PATH`; debe configurarse JDK 17 para Gradle.

## 19. Próximo paso exacto

Revisar este informe y publicar los archivos en GitHub:

```bash
git add .
git commit -m "Migrate backend from MySQL to PostgreSQL and prepare Supabase Render"
git push origin HEAD
```

Después abrir, en este orden:

1. `https://database.new`
2. `https://github.com/PabloCannizzaro/Nutri/actions/workflows/deploy-supabase.yml`
3. `https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2FPabloCannizzaro%2FNutri`

No ejecutar el tercer paso hasta tener la cadena Session Pooler y los valores
de OpenAI.

## 20. Estado final

```text
MIGRACIÓN DE CÓDIGO MYSQL → POSTGRESQL: COMPLETADA
POSTGRESQL LOCAL REAL: VERIFICADO
19 ENTIDADES Y RELACIONES: VERIFICADAS
MIGRACIONES/SEMILLA IDEMPOTENTES: VERIFICADAS
PRUEBAS BACKEND CON DB REAL: 25/25
TYPECHECK/BUILD/AUDIT: CORRECTOS
ANDROID DEBUG: COMPILA, TESTS Y LINT CORRECTOS
MYSQL ACTIVO: ELIMINADO
SUPABASE CLI/ESTRUCTURA: PREPARADOS
RENDER BLUEPRINT: PREPARADO
SUPABASE REMOTO: NO CONECTADO
RENDER PÚBLICO: NO DESPLEGADO
APK RELEASE FINAL: NO GENERADA
SIGUIENTE ACCIÓN: PUBLICAR EN GITHUB Y AUTORIZAR SUPABASE/RENDER
```
