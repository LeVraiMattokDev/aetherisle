import bcrypt from 'bcryptjs';
import { env } from '../env.js';

/**
 * Password hashing.
 *
 * We use `bcryptjs` — a pure-JavaScript implementation of the bcrypt algorithm.
 * It produces standard `$2a$`/`$2b$` bcrypt hashes (identical format to the
 * native `bcrypt` package) but needs no native compilation, which keeps builds
 * and deploys portable. Swap in the native `bcrypt` package here if you prefer;
 * the API and on-disk hashes are compatible.
 */
export async function hashPassword(plain: string): Promise<string> {
  const salt = await bcrypt.genSalt(env.BCRYPT_ROUNDS);
  return bcrypt.hash(plain, salt);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}
