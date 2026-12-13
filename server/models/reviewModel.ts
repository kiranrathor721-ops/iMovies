import { db } from '../db.ts';

export const ReviewModel = {
  listByMovie(movieId: number) {
    return db
      .prepare(`
        SELECT r.*, u.name as author_name
        FROM reviews r
        JOIN users u ON u.id = r.user_id
        WHERE r.movie_id = ? AND r.status = 'approved'
        ORDER BY r.created_at DESC
      `)
      .all(movieId);
  },

  listAll() {
    return db
      .prepare(`
        SELECT r.*, u.name as author_name, u.email as author_email, m.title as movie_title
        FROM reviews r
        JOIN users u ON u.id = r.user_id
        JOIN movies m ON m.id = r.movie_id
        ORDER BY r.created_at DESC
      `)
      .all();
  },

  create(input: { userId: number; movieId: number; rating: number; comment: string }) {
    const rating = Math.min(5, Math.max(1, Math.round(Number(input.rating))));
    const comment = input.comment.trim();
    if (comment.length < 3 || comment.length > 600) {
      throw new Error('Review must be between 3 and 600 characters.');
    }

    const info = db
      .prepare('INSERT INTO reviews (user_id, movie_id, rating, comment) VALUES (?, ?, ?, ?)')
      .run(input.userId, input.movieId, rating, comment);

    return db
      .prepare(`
        SELECT r.*, u.name as author_name
        FROM reviews r
        JOIN users u ON u.id = r.user_id
        WHERE r.id = ?
      `)
      .get(Number(info.lastInsertRowid));
  },

  setStatus(reviewId: number, status: 'approved' | 'hidden') {
    db.prepare('UPDATE reviews SET status = ? WHERE id = ?').run(status, reviewId);
    return db.prepare('SELECT * FROM reviews WHERE id = ?').get(reviewId);
  },

  remove(reviewId: number) {
    return db.prepare('DELETE FROM reviews WHERE id = ?').run(reviewId).changes > 0;
  },
};
