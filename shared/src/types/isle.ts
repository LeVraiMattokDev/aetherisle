import type { BuildingInstance } from './building.js';
import type { IsleId, UserId } from './common.js';

/**
 * The full, owner-facing state of an isle: layout + live economy.
 * Returned by the "my isle" endpoint. Resource values are already settled
 * (server-computed up to `resourcesUpdatedAt`) before being sent.
 */
export interface IsleState {
  id: IsleId;
  ownerId: UserId;
  name: string;

  // Live economy (server-authoritative, settled at read time).
  gold: number;
  aether: number;
  goldCapacity: number;
  aetherCapacity: number;
  goldPerHour: number;
  aetherPerHour: number;
  /** ISO timestamp of the last server-side resource settlement. */
  resourcesUpdatedAt: string;

  // Progression.
  trophies: number;
  coreLevel: number;

  buildings: BuildingInstance[];
}

/**
 * A read-only snapshot of an enemy isle handed to an attacker during
 * matchmaking. Deliberately omits the owner's live economy internals beyond
 * what is needed to render the base and compute lootable resources.
 */
export interface IsleSnapshot {
  isleId: IsleId;
  ownerId: UserId;
  ownerName: string;
  name: string;
  trophies: number;
  coreLevel: number;
  /** Resources currently available to be looted (already capped by the server). */
  availableLoot: { gold: number; aether: number };
  buildings: BuildingInstance[];
}
