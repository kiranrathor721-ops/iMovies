import { db } from '../db.ts';

export const TheatreModel = {
  list() {
    return db
      .prepare(`
        SELECT
          t.*,
          (SELECT COUNT(*) FROM shows s WHERE s.theatre_id = t.id) as active_shows
        FROM theatres t
        ORDER BY t.id ASC
      `)
      .all();
  },

  findById(id: number) {
    return db.prepare('SELECT * FROM theatres WHERE id = ?').get(id);
  },

  create(input: { name: string; location: string; city: string; screens_count: number; amenities: string }) {
    const info = db
      .prepare('INSERT INTO theatres (name, location, city, screens_count, amenities) VALUES (?, ?, ?, ?, ?)')
      .run(
        input.name.trim(),
        input.location.trim(),
        input.city.trim(),
        Math.max(1, Number(input.screens_count) || 4),
        input.amenities.trim()
      );
    return this.findById(Number(info.lastInsertRowid));
  },

  remove(id: number) {
    return db.prepare('DELETE FROM theatres WHERE id = ?').run(id).changes > 0;
  },
};
