import { WebSocketServer, WebSocket } from 'ws';
import type { Server as HttpServer } from 'node:http';
import type { DiscussionSessionMessage } from './session.js';

interface PeerMessage {
  type: 'message' | 'state' | 'join' | 'leave';
  sessionId: string;
  payload?: unknown;
  sender?: string;
}

export class PeerRelay {
  private wss: WebSocketServer | null = null;
  private clients = new Map<string, Set<WebSocket>>();

  attach(server: HttpServer): void {
    this.wss = new WebSocketServer({ server, path: '/collaboration' });
    this.wss.on('connection', (ws, req) => {
      const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
      const sessionId = url.searchParams.get('session');
      const peerId = url.searchParams.get('peer') ?? 'anonymous';

      if (!sessionId) {
        ws.close(4000, 'missing session');
        return;
      }

      if (!this.clients.has(sessionId)) {
        this.clients.set(sessionId, new Set());
      }
      this.clients.get(sessionId)!.add(ws);

      this.broadcast(sessionId, { type: 'join', sessionId, sender: peerId });

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as PeerMessage;
          msg.sessionId = sessionId;
          msg.sender = peerId;
          this.broadcast(sessionId, msg, ws);
        } catch {
          // ignore malformed messages
        }
      });

      ws.on('close', () => {
        const peers = this.clients.get(sessionId);
        if (peers) {
          peers.delete(ws);
          if (peers.size === 0) this.clients.delete(sessionId);
        }
        this.broadcast(sessionId, { type: 'leave', sessionId, sender: peerId });
      });
    });
  }

  broadcast(sessionId: string, msg: PeerMessage, exclude?: WebSocket): void {
    const peers = this.clients.get(sessionId);
    if (!peers) return;
    const data = JSON.stringify(msg);
    for (const ws of peers) {
      if (ws !== exclude && ws.readyState === WebSocket.OPEN) {
        ws.send(data);
      }
    }
  }

  sendToSession(sessionId: string, msg: PeerMessage): void {
    this.broadcast(sessionId, msg);
  }

  notifyMessage(sessionId: string, message: DiscussionSessionMessage): void {
    this.sendToSession(sessionId, {
      type: 'message',
      sessionId,
      payload: message,
    });
  }

  notifyState(sessionId: string, state: string): void {
    this.sendToSession(sessionId, {
      type: 'state',
      sessionId,
      payload: { state },
    });
  }

  close(): void {
    this.wss?.close();
    this.wss = null;
    this.clients.clear();
  }
}
