import type { FastifyReply, FastifyRequest } from 'fastify';
import { requireUser } from '../../plugins/auth.plugin.js';
import { attackPlanBodySchema } from './battle.schemas.js';
import * as battleService from './battle.service.js';

/** POST /battle/find — matchmake and return { battleId, snapshot }. */
export async function findOpponentHandler(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const auth = requireUser(request);
  const match = await battleService.findOpponent(auth.id);
  reply.send(match);
}

/** POST /battle/attack — submit a plan; server resolves it authoritatively. */
export async function attackHandler(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const auth = requireUser(request);
  const body = attackPlanBodySchema.parse(request.body);
  const outcome = await battleService.resolveAttack(auth.id, auth.username, body);
  reply.send(outcome);
}

/** GET /battle/logs — recent raids for the current player. */
export async function battleLogsHandler(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const auth = requireUser(request);
  const logs = await battleService.listBattleLogs(auth.id);
  reply.send({ logs });
}
