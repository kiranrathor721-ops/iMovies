import { db } from '../db.ts';

export const FavoriteModel = {
  listMovieIds(userId: number): number[] {
    const rows = db.prepare('SELECT movie_id FROM favorites WHERE user_id = ?').all(userId) as { movie_id: number }[];
    return rows.map((r) => r.movie_id);
  },

  listDetailed(userId: number) {
    return db
      .prepare(`
        SELECT m.*, f.created_at as saved_at
        FROM favorites f
        JOIN movies m ON m.id = f.movie_id
        WHERE f.user_id = ?
        ORDER BY f.created_at DESC
      `)
      .all(userId);
  },

  toggle(userId: number, movieId: number): { saved: boolean; movieIds: number[] } {
    const existing = db
      .prepare('SELECT id FROM favorites WHERE user_id = ? AND movie_id = ?')
      .get(userId, movieId) as { id: number } | undefined;

    if (existing) {
      db.prepare('DELETE FROM favorites WHERE id = ?').run(existing.id);
      return { saved: false, movieIds: this.listMovieIds(userId) };
    }

    db.prepare('INSERT INTO favorites (user_id, movie_id) VALUES (?, ?)').run(userId, movieId);
    return { saved: true, movieIds: this.listMovieIds(userId) };
  },
};
