# Base de datos activa

La base activa es PostgreSQL. La fuente canónica compatible con Supabase CLI está en:

- `../supabase/migrations/`
- `../supabase/seed.sql`

El backend aplica esos mismos archivos con `npm run db:setup`.

La implementación MySQL retirada se conserva únicamente para auditoría en
`../docs/legacy-mysql/`; no forma parte de la ejecución activa.
