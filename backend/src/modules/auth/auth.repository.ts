import crypto from "node:crypto";
import type { PoolClient, QueryResultRow } from "pg";
import { DateTime } from "luxon";
import { execute, inTransaction, rows } from "../../db/pool.js";
import type { RegisterInput } from "./auth.schemas.js";

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  status: "active" | "disabled";
  name: string;
}

interface UserRow extends QueryResultRow {
  id: string;
  email: string;
  password_hash: string;
  status: "active" | "disabled";
  name: string;
}

interface SessionRow extends QueryResultRow {
  id: string;
  user_id: string;
  refresh_jti: string;
  refresh_token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
}

const mapUser = (row: UserRow): UserRecord => ({
  id: row.id,
  email: row.email,
  passwordHash: row.password_hash,
  status: row.status,
  name: row.name
});

export async function findUserByEmail(email: string): Promise<UserRecord | null> {
  const result = await rows<UserRow>(
    `SELECT u.id, u.email, u.password_hash, u.status, p.name
       FROM users u
       JOIN user_profiles p ON p.user_id = u.id
      WHERE u.email = $1
      LIMIT 1`,
    [email]
  );
  return result[0] ? mapUser(result[0]) : null;
}

export async function findUserById(userId: string): Promise<UserRecord | null> {
  const result = await rows<UserRow>(
    `SELECT u.id, u.email, u.password_hash, u.status, p.name
       FROM users u
       JOIN user_profiles p ON p.user_id = u.id
      WHERE u.id = $1
      LIMIT 1`,
    [userId]
  );
  return result[0] ? mapUser(result[0]) : null;
}

export async function createUser(input: RegisterInput, passwordHash: string): Promise<UserRecord> {
  const userId = crypto.randomUUID();
  const goalHistoryId = crypto.randomUUID();
  const dailyTargetId = crypto.randomUUID();
  const today = DateTime.now().setZone(input.timezone).toISODate()!;

  await inTransaction(async (connection) => {
    await execute(
      "INSERT INTO users (id, email, password_hash) VALUES ($1, $2, $3)",
      [userId, input.email, passwordHash],
      connection
    );
    await execute(
      `INSERT INTO user_profiles (user_id, name, timezone)
       VALUES ($1, $2, $3)`,
      [userId, input.name, input.timezone],
      connection
    );
    await execute("INSERT INTO exercise_profiles (user_id) VALUES ($1)", [userId], connection);
    await execute(
      `INSERT INTO user_goals (user_id, effective_from)
       VALUES ($1, $2)`,
      [userId, today],
      connection
    );
    await execute(
      `INSERT INTO goal_history (
        id, user_id, goal_type, calories, protein_grams, carbohydrate_grams, fat_grams, effective_from
      ) VALUES (
        $1, $2, 'maintain_weight', 2000, 120, 230, 67, $3
      )`,
      [goalHistoryId, userId, today],
      connection
    );
    await execute(
      `INSERT INTO daily_targets (
        id, user_id, target_date, goal_type, calories, protein_grams, carbohydrate_grams, fat_grams
      ) VALUES (
        $1, $2, $3, 'maintain_weight', 2000, 120, 230, 67
      )`,
      [dailyTargetId, userId, today],
      connection
    );
    await execute("INSERT INTO biometric_preferences (user_id) VALUES ($1)", [userId], connection);
    await execute("INSERT INTO streaks (user_id) VALUES ($1)", [userId], connection);
  });

  return {
    id: userId,
    email: input.email,
    passwordHash,
    status: "active",
    name: input.name
  };
}

export async function createSession(params: {
  sessionId: string;
  userId: string;
  refreshJti: string;
  refreshTokenHash: string;
  refreshTokenExpiresAt: string;
  deviceName?: string;
}): Promise<void> {
  await execute(
    `INSERT INTO user_sessions (
      id, user_id, refresh_jti, refresh_token_hash, device_name, expires_at
    ) VALUES (
      $1, $2, $3, $4, $5, $6
    )`,
    [
      params.sessionId,
      params.userId,
      params.refreshJti,
      params.refreshTokenHash,
      params.deviceName ?? null,
      new Date(params.refreshTokenExpiresAt)
    ]
  );
}

export async function findSession(sessionId: string, userId: string): Promise<SessionRow | null> {
  const result = await rows<SessionRow>(
    `SELECT id, user_id, refresh_jti, refresh_token_hash, expires_at, revoked_at
       FROM user_sessions
      WHERE id = $1 AND user_id = $2
      LIMIT 1`,
    [sessionId, userId]
  );
  return result[0] ?? null;
}

export async function rotateSession(params: {
  sessionId: string;
  userId: string;
  previousJti: string;
  refreshJti: string;
  refreshTokenHash: string;
  refreshTokenExpiresAt: string;
}): Promise<boolean> {
  const result = await execute(
    `UPDATE user_sessions
        SET refresh_jti = $1,
            refresh_token_hash = $2,
            expires_at = $3,
            last_used_at = CURRENT_TIMESTAMP
      WHERE id = $4
        AND user_id = $5
        AND refresh_jti = $6
        AND revoked_at IS NULL
        AND expires_at > CURRENT_TIMESTAMP`,
    [
      params.refreshJti,
      params.refreshTokenHash,
      new Date(params.refreshTokenExpiresAt),
      params.sessionId,
      params.userId,
      params.previousJti
    ]
  );
  return result.rowCount === 1;
}

export async function revokeSession(sessionId: string, userId: string): Promise<void> {
  await execute(
    `UPDATE user_sessions
        SET revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP)
      WHERE id = $1 AND user_id = $2`,
    [sessionId, userId]
  );
}

export async function revokeSessionWithConnection(
  sessionId: string,
  userId: string,
  connection: PoolClient
): Promise<void> {
  await execute(
    "UPDATE user_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE id = $1 AND user_id = $2",
    [sessionId, userId],
    connection
  );
}
