import { Prisma, type User } from '@prisma/client';
import type { AuthResponse, PublicUser, UserId } from '@aether/shared';
import { prisma } from '../../db/prisma.js';
import { ConflictError, UnauthorizedError } from '../../utils/errors.js';
import { hashPassword, verifyPassword } from '../../utils/password.js';
import { hashToken, signAccessToken, signRefreshToken, verifyToken } from '../../utils/jwt.js';
import { createStarterIsle } from '../isle/isle.service.js';

/** Strip everything secret from a user row before it leaves the server. */
function toPublicUser(user: User): PublicUser {
  return {
    id: user.id as UserId,
    username: user.username,
    createdAt: user.createdAt.toISOString(),
  };
}

/** Issue a fresh access/refresh pair and persist the (hashed) refresh token. */
async function issueSession(user: User): Promise<AuthResponse> {
  const accessToken = signAccessToken({ userId: user.id as UserId, username: user.username });
  const { token: refreshToken, expiresAt } = signRefreshToken({
    userId: user.id as UserId,
    username: user.username,
  });

  await prisma.refreshToken.create({
    data: { userId: user.id, tokenHash: hashToken(refreshToken), expiresAt },
  });

  return { user: toPublicUser(user), accessToken, refreshToken };
}

/**
 * Register a new player. Creates the account, hashes the password, and provisions
 * the starter isle — all atomically, so a half-created player can never exist.
 */
export async function register(username: string, password: string): Promise<AuthResponse> {
  const passwordHash = await hashPassword(password);
  let user: User;
  try {
    user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({ data: { username, passwordHash } });
      await createStarterIsle(tx, created.id as UserId, `${created.username}'s Isle`);
      return created;
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new ConflictError('That username is already taken.');
    }
    throw err;
  }
  return issueSession(user);
}

/** Authenticate an existing player with username + password. */
export async function login(username: string, password: string): Promise<AuthResponse> {
  const user = await prisma.user.findUnique({ where: { username } });
  // Verify against a real-or-dummy hash either way to blunt user-enumeration
  // timing differences.
  const ok = await verifyPassword(password, user?.passwordHash ?? '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinv');
  if (!user || !ok) {
    throw new UnauthorizedError('Invalid username or password.');
  }
  return issueSession(user);
}

/**
 * Rotate a refresh token: verify it, ensure the stored record is still valid,
 * revoke it, and hand back a brand-new pair. Reusing a revoked token fails.
 */
export async function refresh(refreshToken: string): Promise<AuthResponse> {
  const payload = verifyToken(refreshToken, 'refresh');
  const tokenHash = hashToken(refreshToken);

  const record = await prisma.refreshToken.findUnique({ where: { tokenHash } });
  if (!record || record.revokedAt || record.expiresAt < new Date()) {
    throw new UnauthorizedError('Session expired, please sign in again.');
  }

  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!user) throw new UnauthorizedError('Account no longer exists.');

  // Revoke the old token (rotation) before minting a new session.
  await prisma.refreshToken.update({ where: { id: record.id }, data: { revokedAt: new Date() } });
  return issueSession(user);
}

/** Revoke a refresh token (logout). Idempotent — unknown tokens are a no-op. */
export async function logout(refreshToken: string): Promise<void> {
  const tokenHash = hashToken(refreshToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
