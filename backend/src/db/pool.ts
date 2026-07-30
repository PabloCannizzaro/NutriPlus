import pg, {
  type Pool,
  type PoolClient,
  type QueryResult,
  type QueryResultRow
} from "pg";
import { env } from "../config/env.js";

const { types } = pg;

// PostgreSQL devuelve NUMERIC y BIGINT como texto para evitar pérdida de precisión.
// Este dominio usa rangos acotados mediante CHECK, por lo que convertirlos es seguro.
types.setTypeParser(20, (value) => Number.parseInt(value, 10));
types.setTypeParser(1700, (value) => Number.parseFloat(value));

let pool: Pool | undefined;

function sslConfiguration(): false | { rejectUnauthorized: true } {
  const enabled = env.NODE_ENV === "production" || env.DB_SSL;
  return enabled ? { rejectUnauthorized: true } : false;
}

export function getPool(): Pool {
  if (!pool) {
    pool = new pg.Pool({
      connectionString: env.DATABASE_URL,
      max: env.DB_POOL_MAX,
      connectionTimeoutMillis: env.DB_CONNECTION_TIMEOUT_MS,
      idleTimeoutMillis: env.DB_IDLE_TIMEOUT_MS,
      ssl: sslConfiguration(),
      application_name: "m-team-nutri-backend",
      allowExitOnIdle: env.NODE_ENV === "test"
    });
    pool.on("error", (error) => {
      process.stderr.write(
        `${JSON.stringify({
          level: "error",
          component: "postgres-pool",
          message: error.message
        })}\n`
      );
    });
  }
  return pool;
}

export type DbExecutor = Pool | PoolClient;

export async function rows<T extends QueryResultRow>(
  sql: string,
  params: readonly unknown[] = [],
  executor: DbExecutor = getPool()
): Promise<T[]> {
  const result = await executor.query<T>(sql, [...params]);
  return result.rows;
}

export async function execute<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params: readonly unknown[] = [],
  executor: DbExecutor = getPool()
): Promise<QueryResult<T>> {
  return executor.query<T>(sql, [...params]);
}

export async function checkConnection(executor: DbExecutor = getPool()): Promise<void> {
  await executor.query("SELECT 1");
}

export async function inTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    const currentPool = pool;
    pool = undefined;
    await currentPool.end();
  }
}
