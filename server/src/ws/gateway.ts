import type { FastifyInstance } from 'fastify';
import type { WebSocket } from '@fastify/websocket';
import { userChannel, type ClientMessage, type ServerMessage } from '@aether/shared';
import { subscriber } from '../db/redis.js';
import { verifyToken } from '../utils/jwt.js';

/**
 * Realtime gateway.
 *
 * Flow: a client opens `/ws`, sends `{ t: 'auth', token }`, and on success the
 * connection is subscribed to that user's private Redis channel. Any server
 * process can then `publish` to `user:<id>` (e.g. after a raid) and the message
 * fans out to every live socket for that user — which is what lets a defender
 * learn they were attacked without polling.
 */

type RawData = Buffer | ArrayBuffer | Buffer[];

function toText(raw: RawData): string {
  if (Array.isArray(raw)) return Buffer.concat(raw).toString('utf8');
  if (raw instanceof ArrayBuffer) return Buffer.from(raw).toString('utf8');
  return raw.toString('utf8');
}

function send(socket: WebSocket, message: ServerMessage): void {
  // 1 === WebSocket.OPEN
  if (socket.readyState === 1) socket.send(JSON.stringify(message));
}

/**
 * Routes Redis pub/sub messages to the right sockets. One shared subscriber
 * connection multiplexes every user channel; sockets register interest here.
 */
class ConnectionHub {
  private readonly channels = new Map<string, Set<WebSocket>>();
  private wired = false;

  wire(): void {
    if (this.wired) return;
    this.wired = true;
    subscriber.on('message', (channel: string, message: string) => {
      const sockets = this.channels.get(channel);
      if (!sockets) return;
      for (const socket of sockets) {
        if (socket.readyState === 1) socket.send(message);
      }
    });
  }

  async add(channel: string, socket: WebSocket): Promise<void> {
    let set = this.channels.get(channel);
    if (!set) {
      set = new Set();
      this.channels.set(channel, set);
      await subscriber.subscribe(channel);
    }
    set.add(socket);
  }

  async remove(channel: string, socket: WebSocket): Promise<void> {
    const set = this.channels.get(channel);
    if (!set) return;
    set.delete(socket);
    if (set.size === 0) {
      this.channels.delete(channel);
      await subscriber.unsubscribe(channel);
    }
  }
}

export function registerWebSocketGateway(fastify: FastifyInstance): void {
  const hub = new ConnectionHub();
  hub.wire();

  fastify.get('/ws', { websocket: true }, (socket) => {
    let channel: string | null = null;

    // Drop connections that never authenticate.
    const authTimeout = setTimeout(() => {
      if (!channel) {
        send(socket, { t: 'auth_error', message: 'Authentication timed out.' });
        socket.close();
      }
    }, 10_000);

    socket.on('message', async (raw: RawData) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(toText(raw)) as ClientMessage;
      } catch {
        send(socket, { t: 'error', message: 'Malformed message.' });
        return;
      }

      switch (msg.t) {
        case 'auth': {
          try {
            const payload = verifyToken(msg.token, 'access');
            channel = userChannel(payload.sub);
            await hub.add(channel, socket);
            clearTimeout(authTimeout);
            send(socket, { t: 'auth_ok', userId: payload.sub });
          } catch {
            send(socket, { t: 'auth_error', message: 'Invalid token.' });
            socket.close();
          }
          return;
        }
        case 'ping':
          if (channel) send(socket, { t: 'pong' });
          return;
        case 'subscribe':
          // The user channel is already joined at auth; nothing more to do.
          if (!channel) send(socket, { t: 'auth_error', message: 'Not authenticated.' });
          return;
        default:
          send(socket, { t: 'error', message: 'Unknown message type.' });
      }
    });

    socket.on('close', () => {
      clearTimeout(authTimeout);
      if (channel) void hub.remove(channel, socket);
    });
  });
}
