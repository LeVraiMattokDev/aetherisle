import { z } from 'zod';
import { COMBAT, GRID, TroopType } from '@aether/shared';

const tileSchema = z.object({
  x: z.number().int().min(0).max(GRID.WIDTH - 1),
  y: z.number().int().min(0).max(GRID.HEIGHT - 1),
});

const deploymentOrderSchema = z.object({
  troopType: z.nativeEnum(TroopType),
  tile: tileSchema,
  spawnTick: z.number().int().min(0).max(COMBAT.MAX_TICKS),
});

export const attackPlanBodySchema = z.object({
  battleId: z.string().min(1),
  // A generous upper bound guards against pathological payloads; the real limit
  // is army housing, enforced server-side against the attacker's actual camps.
  orders: z.array(deploymentOrderSchema).min(1, 'Deploy at least one unit').max(300),
});

export type AttackPlanBody = z.infer<typeof attackPlanBodySchema>;
