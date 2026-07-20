import { create } from 'zustand';
import type { BuildingType } from '@aether/shared';

export type View = 'village' | 'battle';

/** The village editor's interaction mode. */
export type EditorMode =
  | { kind: 'idle' }
  | { kind: 'placing'; type: BuildingType }
  | { kind: 'selected'; buildingId: string }
  | { kind: 'moving'; buildingId: string };

interface UiStore {
  view: View;
  editor: EditorMode;
  setView: (view: View) => void;
  startPlacing: (type: BuildingType) => void;
  selectBuilding: (buildingId: string) => void;
  startMoving: (buildingId: string) => void;
  clearEditor: () => void;
}

export const useUiStore = create<UiStore>((set) => ({
  view: 'village',
  editor: { kind: 'idle' },
  setView: (view) => set({ view, editor: { kind: 'idle' } }),
  startPlacing: (type) => set({ editor: { kind: 'placing', type } }),
  selectBuilding: (buildingId) => set({ editor: { kind: 'selected', buildingId } }),
  startMoving: (buildingId) => set({ editor: { kind: 'moving', buildingId } }),
  clearEditor: () => set({ editor: { kind: 'idle' } }),
}));
