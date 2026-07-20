/**
 * @aether/shared — the single source of truth shared by the Aether Isle server
 * and client: domain types, the balance configuration, and the deterministic
 * game engines (grid + combat).
 *
 * Import everything from here, e.g.:
 *   import { BUILDINGS, Simulation, ResourceType } from '@aether/shared';
 */

// Types
export * from './types/common.js';
export * from './types/user.js';
export * from './types/building.js';
export * from './types/isle.js';
export * from './types/battle.js';

// Configuration / balance
export * from './config/game.js';
export * from './config/buildings.js';
export * from './config/troops.js';

// Engines
export * from './engine/grid.js';
export * from './engine/combat.js';

// Realtime protocol
export * from './protocol/ws.js';
