import { z } from 'zod';
import { BuildingType, GRID } from '@aether/shared';

/** A tile coordinate constrained to the playable grid. */
const tileSchema = z.object({
  x: z.number().int().min(0).max(GRID.WIDTH - 1),
  y: z.number().int().min(0).max(GRID.HEIGHT - 1),
});

export const placeBuildingBodySchema = z.object({
  type: z.nativeEnum(BuildingType),
  tile: tileSchema,
});

export const moveBuildingBodySchema = z.object({
  tile: tileSchema,
});

export const buildingIdParamsSchema = z.object({
  id: z.string().min(1),
});

export type PlaceBuildingBody = z.infer<typeof placeBuildingBodySchema>;
export type MoveBuildingBody = z.infer<typeof moveBuildingBodySchema>;
