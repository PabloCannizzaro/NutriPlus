-- Snapshot de referencia.
-- La fuente canónica está en database/migrations y se aplica en orden con:
--   cd backend && npm run db:migrate
SOURCE migrations/001_initial_schema.sql;
SOURCE migrations/002_compliance_rules.sql;
SOURCE seeds/001_minimum_data.sql;
