import { useEffect } from 'react';
import type { ClientMessage, ServerMessage } from '@aether/shared';
import { tokens } from '../api/client';
import { WS_URL } from '../lib/config';
import { fmtNumber } from '../lib/format';
import { useIsleStore } from '../store/isleStore';
import { toast } from '../store/toastStore';

/**
 * Opens the realtime channel and keeps it alive. Right now it surfaces "you
 * were raided" pushes (and refreshes the isle so the loss is reflected), and
 * heartbeats to keep the socket from idling out.
 */
export function useSocket(): void {
  const reloadIsle = useIsleStore((s) => s.load);

  useEffect(() => {
    const token = tokens.access();
    if (!token) return;

    let heartbeat: number | undefined;
    let closed = false;
    const ws = new WebSocket(WS_URL);

    const send = (msg: ClientMessage) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(msg));

    ws.onopen = () => {
      send({ t: 'auth', token });
      heartbeat = window.setInterval(() => send({ t: 'ping' }), 25_000);
    };

    ws.onmessage = (ev) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(ev.data as string) as ServerMessage;
      } catch {
        return;
      }
      if (msg.t === 'raided') {
        toast('warn', `${msg.log.attackerName} raided your isle! −${fmtNumber(msg.log.lootGold)} gold, −${fmtNumber(msg.log.lootAether)} aether`);
        void reloadIsle();
      } else if (msg.t === 'auth_error') {
        // Token likely expired; the REST layer will handle refresh on next call.
      }
    };

    ws.onclose = () => {
      closed = true;
      if (heartbeat) window.clearInterval(heartbeat);
    };

    return () => {
      if (heartbeat) window.clearInterval(heartbeat);
      if (!closed) ws.close();
    };
  }, [reloadIsle]);
}
