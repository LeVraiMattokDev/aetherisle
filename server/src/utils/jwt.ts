import { createHash, randomUUID } from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import type { JwtPayload, UserId } from '@aether/shared';
import { env } from '../env.js';
import { UnauthorizedError } from './errors.js';

/**
 * JWT helpers. Access tokens are short-lived and stateless; refresh tokens are
 * long-lived, carry a unique id (`jti`), and are additionally tracked in the
 * database (hashed) so they can be revoked.
 */

interface SignInput {
  userId: UserId;
  username: string;
}

export function signAccessToken({ userId, username }: SignInput): string {
  const payload: JwtPayload = { sub: userId, username, type: 'access' };
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: env.JWT_ACCESS_TTL } as SignOptions);
}

export function signRefreshToken({ userId, username }: SignInput): {
  token: string;
  jti: string;
  expiresAt: Date;
} {
  const jti = randomUUID();
  const payload: JwtPayload = { sub: userId, username, type: 'refresh' };
  const token = jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_REFRESH_TTL,
    jwtid: jti,
  } as SignOptions);
  const decoded = jwt.decode(token) as { exp?: number } | null;
  const expiresAt = new Date((decoded?.exp ?? Math.floor(Date.now() / 1000)) * 1000);
  return { token, jti, expiresAt };
}

/** Verify a token and assert its `type`. Throws `UnauthorizedError` on failure. */
export function verifyToken(token: string, expected: 'access' | 'refresh'): JwtPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    if (decoded.type !== expected) {
      throw new UnauthorizedError(`Expected a ${expected} token`);
    }
    return decoded;
  } catch (err) {
    if (err instanceof UnauthorizedError) throw err;
    throw new UnauthorizedError('Invalid or expired token');
  }
}

/**
 * Hash a token for at-rest storage. We only ever persist this digest, so a DB
 * leak never exposes usable refresh tokens.
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
