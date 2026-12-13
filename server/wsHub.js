const { WebSocket, WebSocketServer } = require('ws');
const Show = require('./models/showModel');

const LOCK_TTL_MS = 5 * 60 * 1000;
const showRooms = new Map();

function broadcastToShow(showId, payload) {
  const room = showRooms.get(String(showId));
  if (!room) return;
  const serialized = JSON.stringify(payload);
  for (const client of room) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(serialized);
    }
  }
}

async function getCleanShowSnapshot(showId) {
  const show = await Show.findById(showId);
  if (!show) return { bookedSeats: [], lockedSeats: [] };
  const now = Date.now();
  const activeLocks = show.locked_seats.filter((l) => l.expiresAt > now);
  if (activeLocks.length !== show.locked_seats.length) {
    show.locked_seats = activeLocks;
    await show.save();
  }
  return {
    bookedSeats: show.booked_seats,
    lockedSeats: activeLocks,
  };
}

function attachWebSocketHub(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws) => {
    let activeClient = null;

    const detach = () => {
      if (activeClient) {
        const room = showRooms.get(activeClient.showId);
        if (room) {
          room.delete(activeClient);
          if (room.size === 0) showRooms.delete(activeClient.showId);
        }
        activeClient = null;
      }
    };

    ws.on('message', async (raw) => {
      let msg;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }

      const type = String(msg.type || '');
      const showId = String(msg.showId || '');
      const sessionId = typeof msg.sessionId === 'string' ? msg.sessionId.slice(0, 64) : '';
      if (!showId || !sessionId) return;

      if (type === 'join_show') {
        detach();
        activeClient = { ws, showId, sessionId };
        if (!showRooms.has(showId)) showRooms.set(showId, new Set());
        showRooms.get(showId).add(activeClient);
        const snapshot = await getCleanShowSnapshot(showId);
        ws.send(JSON.stringify({ type: 'seat_state', showId, ...snapshot }));
        return;
      }

      if (type === 'lock_seat') {
        const seatId = typeof msg.seatId === 'string' ? msg.seatId.trim().toUpperCase() : '';
        if (!/^[A-Z][0-9]{1,2}$/.test(seatId)) return;

        const show = await Show.findById(showId);
        if (!show) return;

        const now = Date.now();
        show.locked_seats = show.locked_seats.filter((l) => l.expiresAt > now);

        if (show.booked_seats.includes(seatId)) {
          ws.send(JSON.stringify({ type: 'lock_rejected', showId, seatId, reason: 'Seat already booked' }));
          return;
        }

        const existing = show.locked_seats.find((l) => l.seatId === seatId);
        if (existing && existing.sessionId !== sessionId) {
          ws.send(JSON.stringify({ type: 'lock_rejected', showId, seatId, reason: 'Held by another viewer' }));
          return;
        }

        const expiresAt = now + LOCK_TTL_MS;
        show.locked_seats = show.locked_seats.filter((l) => l.seatId !== seatId);
        show.locked_seats.push({ seatId, sessionId, expiresAt });
        await show.save();

        broadcastToShow(showId, { type: 'seat_locked', showId, seatId, sessionId, expiresAt });
        return;
      }

      if (type === 'unlock_seat') {
        const seatId = typeof msg.seatId === 'string' ? msg.seatId.trim().toUpperCase() : '';
        if (!seatId) return;
        const show = await Show.findById(showId);
        if (!show) return;

        const before = show.locked_seats.length;
        show.locked_seats = show.locked_seats.filter(
          (l) => !(l.seatId === seatId && l.sessionId === sessionId)
        );
        if (show.locked_seats.length !== before) {
          await show.save();
          broadcastToShow(showId, { type: 'seat_unlocked', showId, seatId });
        }
      }
    });

    ws.on('close', detach);
    ws.on('error', detach);
  });

  return wss;
}

module.exports = {
  attachWebSocketHub,
  broadcastToShow,
  getCleanShowSnapshot,
};
