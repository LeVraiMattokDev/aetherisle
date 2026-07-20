import { useEffect, useState } from 'react';
import { useIsleStore } from '../store/isleStore';

export interface ProjectedResources {
  gold: number;
  aether: number;
  goldCapacity: number;
  aetherCapacity: number;
  goldPerHour: number;
  aetherPerHour: number;
}

/**
 * Smoothly projects the isle's resource counters forward on the client between
 * server settlements, using the authoritative production rate + last-settled
 * timestamp. Purely cosmetic — the server re-settles the true value on read.
 */
export function useProjectedResources(): ProjectedResources | null {
  const isle = useIsleStore((s) => s.isle);
  const [, setTick] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  if (!isle) return null;

  const elapsedHours = Math.max(0, (Date.now() - new Date(isle.resourcesUpdatedAt).getTime()) / 3_600_000);
  const project = (base: number, perHour: number, cap: number): number => {
    const grown = Math.floor(base + perHour * elapsedHours);
    // Match the server: never display above cap, but don't shrink an over-cap
    // balance (which can happen right after a big raid).
    return Math.min(grown, Math.max(base, cap));
  };

  return {
    gold: project(isle.gold, isle.goldPerHour, isle.goldCapacity),
    aether: project(isle.aether, isle.aetherPerHour, isle.aetherCapacity),
    goldCapacity: isle.goldCapacity,
    aetherCapacity: isle.aetherCapacity,
    goldPerHour: isle.goldPerHour,
    aetherPerHour: isle.aetherPerHour,
  };
}
