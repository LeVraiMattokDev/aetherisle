import type {
  AuthResponse,
  BattleLogEntry,
  BattleResult,
  BuildingType,
  DeploymentOrder,
  IsleSnapshot,
  IsleState,
  PublicUser,
  Tile,
} from '@aether/shared';
import { api } from './client';

/** Typed wrappers around every REST endpoint the client uses. */

export const authApi = {
  register: (username: string, password: string): Promise<AuthResponse> =>
    api.post('/auth/register', { username, password }),
  login: (username: string, password: string): Promise<AuthResponse> =>
    api.post('/auth/login', { username, password }),
  logout: (refreshToken: string): Promise<void> => api.post('/auth/logout', { refreshToken }),
  me: (): Promise<{ user: PublicUser }> => api.get('/auth/me'),
};

export const isleApi = {
  mine: (): Promise<IsleState> => api.get('/isle/me'),
  rename: (name: string): Promise<IsleState> => api.patch('/isle/me', { name }),
};

export const buildingApi = {
  place: (type: BuildingType, tile: Tile): Promise<{ state: IsleState; buildingId: string }> =>
    api.post('/buildings', { type, tile }),
  move: (id: string, tile: Tile): Promise<IsleState> => api.patch(`/buildings/${id}/move`, { tile }),
  upgrade: (id: string): Promise<IsleState> => api.post(`/buildings/${id}/upgrade`),
  remove: (id: string): Promise<IsleState> => api.del(`/buildings/${id}`),
};

export const battleApi = {
  find: (): Promise<{ battleId: string; snapshot: IsleSnapshot }> => api.post('/battle/find'),
  attack: (battleId: string, orders: DeploymentOrder[]): Promise<{ result: BattleResult; log: BattleLogEntry }> =>
    api.post('/battle/attack', { battleId, orders }),
  logs: (): Promise<{ logs: BattleLogEntry[] }> => api.get('/battle/logs'),
};
