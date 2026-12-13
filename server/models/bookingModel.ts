import crypto from 'crypto';
import { db } from '../db.ts';
import { broadcastToShow, getShowSeatSnapshot } from '../wsHub.ts';

export function computeSeatsBreakdown(seats: string[], standardPrice: number, vipPrice: number) {
  let subtotal = 0;
  for (const seat of seats) {
    // Rows G & H are rear VIP recliner rows
    const rowLetter = seat.charAt(0).toUpperCase();
    const isVip = rowLetter === 'G' || rowLetter === 'H';
    subtotal += isVip ? vipPrice : standardPrice;
  }
  const fee = seats.length * 25;
  const total = Math.round(subtotal + fee);
  return { subtotal: Math.round(subtotal), fee, total };
}

export const BookingModel = {
  createAtomic(input: {
    userId: number;
    showId: number;
    seats: string[];
    sessionId: string;
    paymentMethod: string;
    externalTxRef?: string;
  }) {
    const cleanSeats = Array.from(
      new Set(input.seats.map((s) => s.trim().toUpperCase()).filter((s) => /^[A-Z][0-9]{1,2}$/.test(s)))
    );
    if (cleanSeats.length === 0 || cleanSeats.length > 10) {
      throw new Error('Select between 1 and 10 valid seats.');
    }

    const tx = db.transaction(() => {
      const show = db.prepare('SELECT * FROM shows WHERE id = ?').get(input.showId) as
        | { id: number; price: number; vip_price: number; rows_count: number; cols_count: number }
        | undefined;

      if (!show) {
        throw new Error('Selected showtime no longer exists.');
      }

      // Validate seat coordinates inside screen grid
      for (const seat of cleanSeats) {
        const rowIndex = seat.charCodeAt(0) - 65;
        const colNum = Number(seat.slice(1));
        if (rowIndex < 0 || rowIndex >= show.rows_count || colNum < 1 || colNum > show.cols_count) {
          throw new Error(`Seat ${seat} is outside the auditorium layout.`);
        }
      }

      const snapshot = getShowSeatSnapshot(input.showId);
      for (const seat of cleanSeats) {
        if (snapshot.bookedSeats.includes(seat)) {
          throw new Error(`Seat ${seat} was just booked by another guest.`);
        }
        const lock = snapshot.lockedSeats.find((l) => l.seatId === seat);
        if (lock && lock.sessionId !== input.sessionId) {
          throw new Error(`Seat ${seat} is currently held by another viewer.`);
        }
      }

      const totalAmount = computeSeatsBreakdown(cleanSeats, show.price, show.vip_price).total;
      const bookingCode = `IMV-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const txRef =
        input.externalTxRef ||
        `PAY-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

      const info = db
        .prepare(`
          INSERT INTO bookings (booking_code, user_id, show_id, seats_json, total_amount, payment_method, payment_status, booking_status)
          VALUES (?, ?, ?, ?, ?, ?, 'paid', 'confirmed')
        `)
        .run(bookingCode, input.userId, input.showId, JSON.stringify(cleanSeats), totalAmount, input.paymentMethod);

      const bookingId = Number(info.lastInsertRowid);

      db.prepare(`
        INSERT INTO payments (booking_id, transaction_ref, amount, method, status)
        VALUES (?, ?, ?, ?, 'completed')
      `).run(bookingId, txRef, totalAmount, input.paymentMethod);

      // Clear temporary seat locks for these seats
      const deleteLock = db.prepare('DELETE FROM seat_locks WHERE show_id = ? AND seat_id = ?');
      for (const seat of cleanSeats) {
        deleteLock.run(input.showId, seat);
      }

      return { bookingId, bookingCode, txRef, totalAmount, seats: cleanSeats };
    });

    const result = tx();
    broadcastToShow(input.showId, {
      type: 'seats_booked',
      showId: input.showId,
      seats: result.seats,
    });

    return this.findById(result.bookingId);
  },

  findById(bookingId: number) {
    return db
      .prepare(`
        SELECT
          b.*,
          p.transaction_ref,
          p.paid_at,
          s.show_date,
          s.show_time,
          s.screen_name,
          m.id as movie_id,
          m.title as movie_title,
          m.poster_url as movie_poster,
          m.duration_mins as movie_duration,
          m.format_tags as movie_format,
          t.name as theatre_name,
          t.location as theatre_location,
          t.city as theatre_city,
          u.name as user_name,
          u.email as user_email
        FROM bookings b
        JOIN shows s ON s.id = b.show_id
        JOIN movies m ON m.id = s.movie_id
        JOIN theatres t ON t.id = s.theatre_id
        JOIN users u ON u.id = b.user_id
        LEFT JOIN payments p ON p.booking_id = b.id
        WHERE b.id = ?
      `)
      .get(bookingId);
  },

  listByUser(userId: number) {
    return db
      .prepare(`
        SELECT
          b.*,
          p.transaction_ref,
          p.paid_at,
          s.show_date,
          s.show_time,
          s.screen_name,
          m.id as movie_id,
          m.title as movie_title,
          m.poster_url as movie_poster,
          m.duration_mins as movie_duration,
          m.format_tags as movie_format,
          t.name as theatre_name,
          t.location as theatre_location,
          t.city as theatre_city
        FROM bookings b
        JOIN shows s ON s.id = b.show_id
        JOIN movies m ON m.id = s.movie_id
        JOIN theatres t ON t.id = s.theatre_id
        LEFT JOIN payments p ON p.booking_id = b.id
        WHERE b.user_id = ?
        ORDER BY b.created_at DESC
      `)
      .all(userId);
  },

  listAll() {
    return db
      .prepare(`
        SELECT
          b.*,
          p.transaction_ref,
          s.show_date,
          s.show_time,
          s.screen_name,
          m.title as movie_title,
          t.name as theatre_name,
          u.name as user_name,
          u.email as user_email
        FROM bookings b
        JOIN shows s ON s.id = b.show_id
        JOIN movies m ON m.id = s.movie_id
        JOIN theatres t ON t.id = s.theatre_id
        JOIN users u ON u.id = b.user_id
        LEFT JOIN payments p ON p.booking_id = b.id
        ORDER BY b.created_at DESC
      `)
      .all();
  },

  cancel(bookingId: number, userId: number, isAdmin: boolean) {
    const existing = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as
      | { id: number; user_id: number; show_id: number; seats_json: string; booking_status: string }
      | undefined;

    if (!existing) throw new Error('Booking not found.');
    if (!isAdmin && existing.user_id !== userId) throw new Error('Access denied.');
    if (existing.booking_status === 'cancelled') throw new Error('Booking is already cancelled.');

    db.prepare("UPDATE bookings SET booking_status = 'cancelled', payment_status = 'refunded' WHERE id = ?").run(bookingId);

    const snapshot = getShowSeatSnapshot(existing.show_id);
    broadcastToShow(existing.show_id, {
      type: 'seat_state',
      showId: existing.show_id,
      ...snapshot,
    });

    return this.findById(bookingId);
  },

  reschedule(bookingId: number, userId: number, newShowId: number) {
    const tx = db.transaction(() => {
      const existing = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId) as
        | { id: number; user_id: number; show_id: number; seats_json: string; booking_status: string }
        | undefined;

      if (!existing) throw new Error('Booking not found.');
      if (existing.user_id !== userId) throw new Error('Access denied.');
      if (existing.booking_status === 'cancelled') throw new Error('Cannot reschedule a cancelled ticket.');
      if (existing.show_id === newShowId) throw new Error('Select a different showtime to reschedule.');

      const targetShow = db.prepare('SELECT * FROM shows WHERE id = ?').get(newShowId) as
        | { id: number; movie_id: number }
        | undefined;
      if (!targetShow) throw new Error('Target showtime not found.');

      const seats = JSON.parse(existing.seats_json) as string[];
      const targetSnapshot = getShowSeatSnapshot(newShowId);

      // Keep same seats if free, otherwise assign first N open seats
      const allSeatsFree = seats.every((s) => !targetSnapshot.bookedSeats.includes(s));
      let assignedSeats = seats;
      if (!allSeatsFree) {
        const candidates: string[] = [];
        for (let r = 0; r < 8; r++) {
          for (let c = 1; c <= 10; c++) {
            const code = `${String.fromCharCode(65 + r)}${c}`;
            if (!targetSnapshot.bookedSeats.includes(code)) {
              candidates.push(code);
              if (candidates.length === seats.length) break;
            }
          }
          if (candidates.length === seats.length) break;
        }
        if (candidates.length < seats.length) {
          throw new Error('Not enough seats available on the selected showtime.');
        }
        assignedSeats = candidates;
      }

      const oldShowId = existing.show_id;
      db.prepare("UPDATE bookings SET show_id = ?, seats_json = ?, booking_status = 'rescheduled' WHERE id = ?").run(
        newShowId,
        JSON.stringify(assignedSeats),
        bookingId
      );

      return { oldShowId, newShowId };
    });

    const { oldShowId, newShowId: updatedShowId } = tx();
    broadcastToShow(oldShowId, { type: 'seat_state', showId: oldShowId, ...getShowSeatSnapshot(oldShowId) });
    broadcastToShow(updatedShowId, { type: 'seat_state', showId: updatedShowId, ...getShowSeatSnapshot(updatedShowId) });

    return this.findById(bookingId);
  },
};
