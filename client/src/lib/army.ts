import {
  BuildingCategory,
  ECONOMY,
  getBuildingDef,
  getLevelStats,
  getTroopDef,
  type BuildingInstance,
  type DeploymentOrder,
} from '@aether/shared';

/**
 * Client-side mirror of the server's housing math — used purely for UX (showing
 * remaining capacity while planning). The server remains the authority and will
 * reject an over-capacity army regardless of what the client believes.
 */
export function computeHousing(buildings: BuildingInstance[]): number {
  let housing = ECONOMY.BASE_HOUSING;
  for (const b of buildings) {
    if (b.constructing) continue;
    if (getBuildingDef(b.type).category === BuildingCategory.Army) {
      housing += getLevelStats(b.type, b.level).housing ?? 0;
    }
  }
  return housing;
}

export function housingUsed(orders: DeploymentOrder[]): number {
  return orders.reduce((sum, o) => sum + getTroopDef(o.troopType).housingSpace, 0);
}
