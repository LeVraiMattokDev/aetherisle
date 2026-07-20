import { create } from 'zustand';
import type { BuildingType, IsleState, Tile } from '@aether/shared';
import { ApiError } from '../api/client';
import { buildingApi, isleApi } from '../api/endpoints';

interface IsleStore {
  isle: IsleState | null;
  loading: boolean;
  /** True while a mutating action (place/upgrade/…) is in flight. */
  busy: boolean;
  error: string | null;

  load: () => Promise<void>;
  applyState: (state: IsleState) => void;
  clearError: () => void;

  place: (type: BuildingType, tile: Tile) => Promise<string | null>;
  move: (id: string, tile: Tile) => Promise<boolean>;
  upgrade: (id: string) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
  rename: (name: string) => Promise<void>;
}

const message = (err: unknown, fallback: string): string =>
  err instanceof ApiError ? err.message : fallback;

export const useIsleStore = create<IsleStore>((set) => ({
  isle: null,
  loading: false,
  busy: false,
  error: null,

  load: async () => {
    set({ loading: true, error: null });
    try {
      const isle = await isleApi.mine();
      set({ isle, loading: false });
    } catch (err) {
      set({ loading: false, error: message(err, 'Could not load your isle') });
    }
  },

  applyState: (state) => set({ isle: state }),
  clearError: () => set({ error: null }),

  place: async (type, tile) => {
    set({ busy: true, error: null });
    try {
      const { state, buildingId } = await buildingApi.place(type, tile);
      set({ isle: state, busy: false });
      return buildingId;
    } catch (err) {
      set({ busy: false, error: message(err, 'Could not place building') });
      return null;
    }
  },

  move: async (id, tile) => {
    set({ busy: true, error: null });
    try {
      const state = await buildingApi.move(id, tile);
      set({ isle: state, busy: false });
      return true;
    } catch (err) {
      set({ busy: false, error: message(err, 'Could not move building') });
      return false;
    }
  },

  upgrade: async (id) => {
    set({ busy: true, error: null });
    try {
      const state = await buildingApi.upgrade(id);
      set({ isle: state, busy: false });
      return true;
    } catch (err) {
      set({ busy: false, error: message(err, 'Could not upgrade building') });
      return false;
    }
  },

  remove: async (id) => {
    set({ busy: true, error: null });
    try {
      const state = await buildingApi.remove(id);
      set({ isle: state, busy: false });
      return true;
    } catch (err) {
      set({ busy: false, error: message(err, 'Could not remove building') });
      return false;
    }
  },

  rename: async (name) => {
    try {
      const state = await isleApi.rename(name);
      set({ isle: state });
    } catch (err) {
      set({ error: message(err, 'Could not rename isle') });
    }
  },
}));
