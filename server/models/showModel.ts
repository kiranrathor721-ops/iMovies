import { db } from '../db.ts';
import { getShowSeatSnapshot } from '../wsHub.ts';

export const ShowModel = {
  list(filters?: { movieId?: number; theatreId?: number; date?: string }) {
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (filters?.movieId) {
      clauses.push('s.movie_id = ?');
      params.push(filters.movieId);
    }
    if (filters?.theatreId) {
      clauses.push('s.theatre_id = ?');
      params.push(filters.theatreId);
    }
    if (filters?.date) {
      clauses.push('s.show_date = ?');
      params.push(filters.date);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';

    const rows = db
      .prepare(`
        SELECT
          s.*,
          m.title as movie_title,
          m.poster_url as movie_poster,
          m.duration_mins as movie_duration,
          m.genre as movie_genre,
          t.name as theatre_name,
          t.location as theatre_location,
          t.city as theatre_city
        FROM shows s
        JOIN movies m ON m.id = s.movie_id
        JOIN theatres t ON t.id = s.theatre_id
        ${where}
        ORDER BY s.show_date ASC, s.show_time ASC
      `)
      .all(...params) as Array<Record<string, unknown>>;

    return rows.map((row) => {
      const snapshot = getShowSeatSnapshot(Number(row.id));
      const totalSeats = Number(row.rows_count) * Number(row.cols_count);
      return {
        ...row,
        total_seats: totalSeats,
        booked_count: snapshot.bookedSeats.length,
        available_seats: Math.max(0, totalSeats - snapshot.bookedSeats.length),
      };
    });
  },

  findById(id: number) {
    const show = db
      .prepare(`
        SELECT
          s.*,
          m.title as movie_title,
          m.poster_url as movie_poster,
          m.duration_mins as movie_duration,
          m.genre as movie_genre,
          m.language as movie_language,
          m.format_tags as movie_format,
          t.name as theatre_name,
          t.location as theatre_location,
          t.city as theatre_city,
          t.amenities as theatre_amenities
        FROM shows s
        JOIN movies m ON m.id = s.movie_id
        JOIN theatres t ON t.id = s.theatre_id
        WHERE s.id = ?
      `)
      .get(id) as Record<string, unknown> | undefined;

    if (!show) return null;

    const snapshot = getShowSeatSnapshot(id);
    return {
      ...show,
      booked_seats: snapshot.bookedSeats,
      locked_seats: snapshot.lockedSeats,
    };
  },

  create(input: {
    movie_id: number;
    theatre_id: number;
    screen_name: string;
    show_date: string;
    show_time: string;
    price: number;
    vip_price: number;
    rows_count?: number;
    cols_count?: number;
  }) {
    const info = db
      .prepare(`
        INSERT INTO shows (movie_id, theatre_id, screen_name, show_date, show_time, price, vip_price, rows_count, cols_count)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        Number(input.movie_id),
        Number(input.theatre_id),
        input.screen_name.trim(),
        input.show_date.trim(),
        input.show_time.trim(),
        Number(input.price),
        Number(input.vip_price),
        Math.min(12, Math.max(5, Number(input.rows_count) || 8)),
        Math.min(14, Math.max(6, Number(input.cols_count) || 10))
      );

    return this.findById(Number(info.lastInsertRowid));
  },

  remove(id: number) {
    return db.prepare('DELETE FROM shows WHERE id = ?').run(id).changes > 0;
  },
};
