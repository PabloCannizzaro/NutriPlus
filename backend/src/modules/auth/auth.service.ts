import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { env } from "../../config/env.js";
import { AppError, unauthorized } from "../../shared/app-error.js";
import type { LoginInput, RegisterInput } from "./auth.schemas.js";
import {
  createSession,
  createUser,
  findSession,
  findUserByEmail,
  findUserById,
  revokeSession,
  rotateSession
} from "./auth.repository.js";
import {
  hashRefreshToken,
  issueTokenPair,
  safeTokenHashEquals,
  verifyRefreshToken,
  type TokenPair
} from "./token.service.js";

export interface AuthResult extends TokenPair {
  user: {
    id: string;
    email: string;
    name: string;
  };
}

function publicProfile({ id, email, name }: AuthResult["user"]): AuthResult["user"] {
  return { id, email, name };
}

async function startSession(
  user: AuthResult["user"],
  deviceName?: string
): Promise<AuthResult> {
  const sessionId = crypto.randomUUID();
  const tokens = issueTokenPair(user.id, sessionId);
  await createSession({
    sessionId,
    userId: user.id,
    refreshJti: tokens.refreshJti,
    refreshTokenHash: hashRefreshToken(tokens.refreshToken),
    refreshTokenExpiresAt: tokens.refreshTokenExpiresAt,
    ...(deviceName ? { deviceName } : {})
  });
  return { ...tokens, user: publicProfile(user) };
}

export async function register(input: RegisterInput): Promise<AuthResult> {
  if (await findUserByEmail(input.email)) {
    throw new AppError(409, "EMAIL_ALREADY_EXISTS", "Ya existe una cuenta con ese correo");
  }
  const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_ROUNDS);
  try {
    const user = await createUser(input, passwordHash);
    return await startSession(user, input.deviceName);
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && error.code === "23505") {
      throw new AppError(409, "EMAIL_ALREADY_EXISTS", "Ya existe una cuenta con ese correo");
    }
    throw error;
  }
}

export async function login(input: LoginInput): Promise<AuthResult> {
  const user = await findUserByEmail(input.email);
  if (!user || user.status !== "active" || !(await bcrypt.compare(input.password, user.passwordHash))) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Correo o contraseña incorrectos");
  }
  return startSession(user, input.deviceName);
}

export async function refresh(refreshToken: string): Promise<AuthResult> {
  const payload = verifyRefreshToken(refreshToken);
  const session = await findSession(payload.sessionId, payload.sub);
  if (
    !session ||
    session.revoked_at ||
    session.expires_at.getTime() <= Date.now() ||
    session.refresh_jti !== payload.jti ||
    !safeTokenHashEquals(refreshToken, session.refresh_token_hash)
  ) {
    if (session) await revokeSession(session.id, session.user_id);
    throw unauthorized();
  }

  const user = await findUserById(payload.sub);
  if (!user || user.status !== "active") throw unauthorized();
  const tokens = issueTokenPair(user.id, session.id);
  const rotated = await rotateSession({
    sessionId: session.id,
    userId: user.id,
    previousJti: session.refresh_jti,
    refreshJti: tokens.refreshJti,
    refreshTokenHash: hashRefreshToken(tokens.refreshToken),
    refreshTokenExpiresAt: tokens.refreshTokenExpiresAt
  });
  if (!rotated) throw unauthorized();
  return {
    ...tokens,
    user: publicProfile(user)
  };
}

export const logout = revokeSession;
