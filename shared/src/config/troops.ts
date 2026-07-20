import { TargetPreference, TroopType, type TroopDefinition } from '../types/battle.js';

/**
 * Balance table for every attacker unit. Used by the deterministic combat
 * engine (shared) and by the client to build the deployment bar.
 */
export const TROOPS: Record<TroopType, TroopDefinition> = {
  [TroopType.Militia]: {
    type: TroopType.Militia,
    displayName: 'Militia',
    hitpoints: 120,
    damage: 16,
    attackSpeed: 1,
    moveSpeed: 2.4,
    range: 0.75,
    housingSpace: 1,
    flying: false,
    targetPreference: TargetPreference.Any,
    cost: { gold: 40, aether: 0 },
  },
  [TroopType.Skyraider]: {
    type: TroopType.Skyraider,
    displayName: 'Skyraider',
    hitpoints: 90,
    damage: 22,
    attackSpeed: 1.2,
    moveSpeed: 3.2,
    range: 1.5,
    housingSpace: 2,
    flying: true,
    targetPreference: TargetPreference.Any,
    cost: { gold: 60, aether: 40 },
  },
  [TroopType.Golem]: {
    type: TroopType.Golem,
    displayName: 'Golem',
    hitpoints: 900,
    damage: 30,
    attackSpeed: 0.6,
    moveSpeed: 1.4,
    range: 0.9,
    housingSpace: 6,
    flying: false,
    targetPreference: TargetPreference.Defenses,
    cost: { gold: 200, aether: 120 },
  },
  [TroopType.Bomber]: {
    type: TroopType.Bomber,
    displayName: 'Bomber',
    hitpoints: 150,
    damage: 90,
    attackSpeed: 0.8,
    moveSpeed: 2.0,
    range: 0.75,
    housingSpace: 2,
    flying: false,
    targetPreference: TargetPreference.WallsFirst,
    cost: { gold: 80, aether: 60 },
  },
};

export function getTroopDef(type: TroopType): TroopDefinition {
  const def = TROOPS[type];
  if (!def) throw new Error(`Unknown troop type: ${type}`);
  return def;
}
