import type { UserId } from './common.js';

/**
 * The publicly-safe representation of a player account.
 * Never contains the password hash or any secret — this is what the API
 * returns to clients and what the auth store keeps in memory.
 */
export interface PublicUser {
  id: UserId;
  username: string;
  createdAt: string; // ISO-8601
}

/** Payload encoded inside a signed JWT access token. */
export interface JwtPayload {
  sub: UserId;
  username: string;
  /** token type — lets us reject a refresh token where an access token is expected */
  type: 'access' | 'refresh';
}

/** Response returned by /auth/register and /auth/login. */
export interface AuthResponse {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
}
