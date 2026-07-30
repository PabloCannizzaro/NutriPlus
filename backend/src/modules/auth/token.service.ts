import crypto from "node:crypto";
import jwt, { type JwtPayload, type SignOptions } from "jsonwebtoken";
import { env } from "../../config/env.js";
import { unauthorized } from "../../shared/app-error.js";

interface TokenPayload extends JwtPayload {
  sub: string;
  sessionId: string;
  type: "access" | "refresh";
  jti?: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
  refreshJti: string;
}

function signOptions(expiresIn: string, jwtid?: string): SignOptions {
  return {
    expiresIn: expiresIn as NonNullable<SignOptions["expiresIn"]>,
    issuer: "m-team-nutri",
    audience: "m-team-nutri-android",
    ...(jwtid ? { jwtid } : {})
  };
}

export function issueTokenPair(userId: string, sessionId: string): TokenPair {
  const refreshJti = crypto.randomUUID();
  const accessToken = jwt.sign(
    { sessionId, type: "access" },
    env.JWT_ACCESS_SECRET,
    { ...signOptions(env.JWT_ACCESS_TTL), subject: userId }
  );
  const refreshToken = jwt.sign(
    { sessionId, type: "refresh" },
    env.JWT_REFRESH_SECRET,
    { ...signOptions(env.JWT_REFRESH_TTL, refreshJti), subject: userId }
  );
  const accessPayload = jwt.decode(accessToken) as JwtPayload;
  const refreshPayload = jwt.decode(refreshToken) as JwtPayload;
  return {
    accessToken,
    refreshToken,
    accessTokenExpiresAt: new Date((accessPayload.exp ?? 0) * 1_000).toISOString(),
    refreshTokenExpiresAt: new Date((refreshPayload.exp ?? 0) * 1_000).toISOString(),
    refreshJti
  };
}

function verifyWithSecret(token: string, secret: string, expectedType: "access" | "refresh"): TokenPayload {
  try {
    const payload = jwt.verify(token, secret, {
      issuer: "m-team-nutri",
      audience: "m-team-nutri-android"
    }) as TokenPayload;
    if (payload.type !== expectedType || !payload.sub || !payload.sessionId) throw new Error("Tipo inválido");
    return payload;
  } catch {
    throw unauthorized();
  }
}

export const verifyAccessToken = (token: string) =>
  verifyWithSecret(token, env.JWT_ACCESS_SECRET, "access");

export const verifyRefreshToken = (token: string) =>
  verifyWithSecret(token, env.JWT_REFRESH_SECRET, "refresh");

export const hashRefreshToken = (token: string) =>
  crypto.createHash("sha256").update(token, "utf8").digest("hex");

export function safeTokenHashEquals(actualToken: string, expectedHash: string): boolean {
  const actualHash = Buffer.from(hashRefreshToken(actualToken), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actualHash.length === expected.length && crypto.timingSafeEqual(actualHash, expected);
}
