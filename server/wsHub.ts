import type { Server as HttpServer } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import { db } from './db.ts';

const LOCK_TTL_MS = 5 * 60 * 1000; // 5-minute temporary seat hold

interface RoomClient {
  ws: WebSocket;
  showId: number;
  sessionId: string;
}

const showRooms = new Map<number, Set<RoomClient>>();

export function getShowSeatSnapshot(showId: number) {
  const now = Date.now();
  db.prepare('DELETE FROM seat_locks WHERE show_id = ? AND expires_at <= ?').run(showId, now);

  const confirmedRows = db
    .prepare("SELECT seats_json FROM bookings WHERE show_id = ? AND booking_status != 'cancelled'")
    .all(showId) as { seats_json: string }[];

  const bookedSeats: string[] = [];
  for (const row of confirmedRows) {
    try {
      const parsed = JSON.parse(row.seats_json);
      if (Array.isArray(parsed)) {
        for (const s of parsed) {
          if (typeof s === 'string') bookedSeats.push(s);
        }
      }
    } catch {
      // ignore malformed JSON
    }
  }

  const locks = db
    .prepare('SELECT seat_id, session_id, expires_at FROM seat_locks WHERE show_id = ? AND expires_at > ?')
    .all(showId, now) as { seat_id: string; session_id: string; expires_at: number }[];

  return {
    bookedSeats: Array.from(new Set(bookedSeats)),
    lockedSeats: locks.map((l) => ({
      seatId: l.seat_id,
      sessionId: l.session_id,
      expiresAt: l.expires_at,
    })),
  };
}

export function broadcastToShow(showId: number, payload: Record<string, unknown>) {
  const room = showRooms.get(showId);
  if (!room) return;
  const serialized = JSON.stringify(payload);
  for (const client of room) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(serialized);
    }
  }
}

export function attachWebSocketHub(httpServer: HttpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws) => {
    let activeClient: RoomClient | null = null;

    const detach = () => {
      if (activeClient) {
        const room = showRooms.get(activeClient.showId);
        if (room) {
          room.delete(activeClient);
          if (room.size === 0) {
            showRooms.delete(activeClient.showId);
          }
        }
        activeClient = null;
      }
    };

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }

      const type = String(msg.type || '');
      const showId = Number(msg.showId);
      const sessionId = typeof msg.sessionId === 'string' ? msg.sessionId.slice(0, 64) : '';

      if (!Number.isInteger(showId) || showId <= 0 || !sessionId) {
        return;
      }

      if (type === 'join_show') {
        detach();
        activeClient = { ws, showId, sessionId };
        if (!showRooms.has(showId)) {
          showRooms.set(showId, new Set());
        }
        showRooms.get(showId)!.add(activeClient);
        const snapshot = getShowSeatSnapshot(showId);
        ws.send(JSON.stringify({ type: 'seat_state', showId, ...snapshot }));
        return;
      }

      if (type === 'lock_seat') {
        const seatId = typeof msg.seatId === 'string' ? msg.seatId.trim().toUpperCase() : '';
        if (!/^[A-Z][0-9]{1,2}$/.test(seatId)) return;

        const now = Date.now();
        const expiresAt = now + LOCK_TTL_MS;
        const snapshot = getShowSeatSnapshot(showId);

        if (snapshot.bookedSeats.includes(seatId)) {
          ws.send(JSON.stringify({ type: 'lock_rejected', showId, seatId, reason: 'Seat already booked' }));
          return;
        }

        const existingLock = snapshot.lockedSeats.find((l) => l.seatId === seatId);
        if (existingLock && existingLock.sessionId !== sessionId) {
          ws.send(JSON.stringify({ type: 'lock_rejected', showId, seatId, reason: 'Held by another guest' }));
          return;
        }

        db.prepare(`
          INSERT INTO seat_locks (show_id, seat_id, session_id, expires_at)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(show_id, seat_id) DO UPDATE SET
            session_id = excluded.session_id,
            expires_at = excluded.expires_at
        `).run(showId, seatId, sessionId, expiresAt);

        broadcastToShow(showId, {
          type: 'seat_locked',
          showId,
          seatId,
          sessionId,
          expiresAt,
        });
        return;
      }

      if (type === 'unlock_seat') {
        const seatId = typeof msg.seatId === 'string' ? msg.seatId.trim().toUpperCase() : '';
        if (!seatId) return;

        const res = db
          .prepare('DELETE FROM seat_locks WHERE show_id = ? AND seat_id = ? AND session_id = ?')
          .run(showId, seatId, sessionId);

        if (res.changes > 0) {
          broadcastToShow(showId, {
            type: 'seat_unlocked',
            showId,
            seatId,
          });
        }
      }
    });

    ws.on('close', detach);
    ws.on('error', detach);
  });

  // Periodically clear expired temporary holds and update viewers
  const timer = setInterval(() => {
    const now = Date.now();
    const expired = db
      .prepare('SELECT DISTINCT show_id FROM seat_locks WHERE expires_at <= ?')
      .all(now) as { show_id: number }[];

    if (expired.length > 0) {
      db.prepare('DELETE FROM seat_locks WHERE expires_at <= ?').run(now);
      for (const row of expired) {
        const snapshot = getShowSeatSnapshot(row.show_id);
        broadcastToShow(row.show_id, {
          type: 'seat_state',
          showId: row.show_id,
          ...snapshot,
        });
      }
    }
  }, 15000);

  wss.on('close', () => clearInterval(timer));
  return wss;
}
