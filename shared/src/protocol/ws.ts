import type { BattleResult, BattleLogEntry } from '../types/battle.js';
import type { BuildingInstance } from '../types/building.js';

/**
 * The realtime WebSocket contract. Messages are JSON with a discriminating
 * `t` (type) field. Keeping both directions in one shared file guarantees the
 * client and server never drift apart on the wire format.
 */

/** Messages the client sends to the server. */
export type ClientMessage =
  | { t: 'auth'; token: string }
  | { t: 'ping' }
  | { t: 'subscribe'; channel: 'isle' };

/** Messages the server pushes to the client. */
export type ServerMessage =
  | { t: 'auth_ok'; userId: string }
  | { t: 'auth_error'; message: string }
  | { t: 'pong' }
  /** A live resource sync so the UI can tick without polling the REST API. */
  | { t: 'resource_sync'; gold: number; aether: number; goldPerHour: number; aetherPerHour: number; at: string }
  /** A build/upgrade timer finished server-side. */
  | { t: 'building_ready'; building: BuildingInstance }
  /** Someone raided this player's isle while they were away. */
  | { t: 'raided'; result: BattleResult; log: BattleLogEntry }
  | { t: 'error'; message: string };

/** Redis pub/sub channel name for a user's private event stream. */
export const userChannel = (userId: string): string => `user:${userId}`;
