import { create } from 'zustand';
import {
  TroopType,
  type BattleLogEntry,
  type BattleResult,
  type DeploymentOrder,
  type IsleSnapshot,
  type Tile,
} from '@aether/shared';
import { ApiError } from '../api/client';
import { battleApi } from '../api/endpoints';
import { useIsleStore } from './isleStore';

export type BattlePhase = 'idle' | 'searching' | 'planning' | 'replaying' | 'result';

interface BattleStore {
  phase: BattlePhase;
  battleId: string | null;
  snapshot: IsleSnapshot | null;
  orders: DeploymentOrder[];
  selectedTroop: TroopType;
  result: BattleResult | null;
  log: BattleLogEntry | null;
  error: string | null;

  find: () => Promise<void>;
  setSelectedTroop: (troop: TroopType) => void;
  deploy: (tile: Tile) => void;
  undoLastOrder: () => void;
  clearOrders: () => void;
  launch: () => Promise<void>;
  finishReplay: () => void;
  reset: () => void;
}

export const useBattleStore = create<BattleStore>((set, get) => ({
  phase: 'idle',
  battleId: null,
  snapshot: null,
  orders: [],
  selectedTroop: TroopType.Militia,
  result: null,
  log: null,
  error: null,

  find: async () => {
    set({ phase: 'searching', error: null, snapshot: null, orders: [], result: null, log: null });
    try {
      const { battleId, snapshot } = await battleApi.find();
      set({ phase: 'planning', battleId, snapshot });
    } catch (err) {
      set({ phase: 'idle', error: err instanceof ApiError ? err.message : 'No opponent found' });
    }
  },

  setSelectedTroop: (troop) => set({ selectedTroop: troop }),

  deploy: (tile) => {
    const { phase, selectedTroop, orders } = get();
    if (phase !== 'planning') return;
    // All units in a plan spawn at tick 0 (a simultaneous assault).
    set({ orders: [...orders, { troopType: selectedTroop, tile, spawnTick: 0 }] });
  },

  undoLastOrder: () => set((s) => ({ orders: s.orders.slice(0, -1) })),
  clearOrders: () => set({ orders: [] }),

  launch: async () => {
    const { battleId, orders } = get();
    if (!battleId || orders.length === 0) return;
    set({ error: null });
    try {
      const { result, log } = await battleApi.attack(battleId, orders);
      // Play the replay first; the result overlay appears when it finishes.
      set({ result, log, phase: 'replaying' });
      // Our loot + trophies just changed server-side — refresh the isle.
      void useIsleStore.getState().load();
    } catch (err) {
      set({ error: err instanceof ApiError ? err.message : 'Attack failed' });
    }
  },

  finishReplay: () => {
    if (get().phase === 'replaying') set({ phase: 'result' });
  },

  reset: () =>
    set({
      phase: 'idle',
      battleId: null,
      snapshot: null,
      orders: [],
      result: null,
      log: null,
      error: null,
    }),
}));
