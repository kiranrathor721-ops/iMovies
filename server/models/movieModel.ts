import { db } from '../db.ts';

export interface MovieInput {
  title: string;
  synopsis: string;
  genre: string;
  language: string;
  duration_mins: number;
  cast_list: string;
  director: string;
  release_date: string;
  rating: number;
  poster_url: string;
  backdrop_url?: string;
  format_tags?: string;
  is_featured?: number;
}

export const MovieModel = {
  list(filters?: { search?: string; genre?: string; language?: string }) {
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (filters?.search && filters.search.trim()) {
      const q = `%${filters.search.trim()}%`;
      clauses.push('(m.title LIKE ? OR m.director LIKE ? OR m.cast_list LIKE ?)');
      params.push(q, q, q);
    }
    if (filters?.genre && filters.genre !== 'All') {
      clauses.push('m.genre = ?');
      params.push(filters.genre);
    }
    if (filters?.language && filters.language !== 'All') {
      clauses.push('m.language = ?');
      params.push(filters.language);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';

    return db
      .prepare(`
        SELECT
          m.*,
          (SELECT COUNT(*) FROM shows s WHERE s.movie_id = m.id) as show_count,
          (SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.movie_id = m.id AND r.status = 'approved') as user_rating,
          (SELECT COUNT(*) FROM reviews r WHERE r.movie_id = m.id AND r.status = 'approved') as review_count
        FROM movies m
        ${where}
        ORDER BY m.is_featured DESC, m.id ASC
      `)
      .all(...params);
  },

  findById(id: number) {
    return db
      .prepare(`
        SELECT
          m.*,
          (SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.movie_id = m.id AND r.status = 'approved') as user_rating,
          (SELECT COUNT(*) FROM reviews r WHERE r.movie_id = m.id AND r.status = 'approved') as review_count
        FROM movies m
        WHERE m.id = ?
      `)
      .get(id);
  },

  create(input: MovieInput) {
    const info = db
      .prepare(`
        INSERT INTO movies (title, synopsis, genre, language, duration_mins, cast_list, director, release_date, rating, poster_url, backdrop_url, format_tags, is_featured)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.title.trim(),
        input.synopsis.trim(),
        input.genre.trim(),
        input.language.trim(),
        Number(input.duration_mins) || 120,
        input.cast_list.trim(),
        input.director.trim(),
        input.release_date.trim(),
        Number(input.rating) || 8.0,
        input.poster_url.trim(),
        (input.backdrop_url || '').trim(),
        (input.format_tags || 'Digital 2K').trim(),
        input.is_featured ? 1 : 0
      );
    return this.findById(Number(info.lastInsertRowid));
  },

  update(id: number, input: Partial<MovieInput>) {
    const existing = this.findById(id) as Record<string, unknown> | undefined;
    if (!existing) return null;

    db.prepare(`
      UPDATE movies SET
        title = ?,
        synopsis = ?,
        genre = ?,
        language = ?,
        duration_mins = ?,
        cast_list = ?,
        director = ?,
        release_date = ?,
        rating = ?,
        poster_url = ?,
        backdrop_url = ?,
        format_tags = ?,
        is_featured = ?
      WHERE id = ?
    `).run(
      (input.title ?? String(existing.title)).trim(),
      (input.synopsis ?? String(existing.synopsis)).trim(),
      (input.genre ?? String(existing.genre)).trim(),
      (input.language ?? String(existing.language)).trim(),
      Number(input.duration_mins ?? existing.duration_mins),
      (input.cast_list ?? String(existing.cast_list)).trim(),
      (input.director ?? String(existing.director)).trim(),
      (input.release_date ?? String(existing.release_date)).trim(),
      Number(input.rating ?? existing.rating),
      (input.poster_url ?? String(existing.poster_url)).trim(),
      (input.backdrop_url ?? String(existing.backdrop_url || '')).trim(),
      (input.format_tags ?? String(existing.format_tags || 'Standard')).trim(),
      input.is_featured !== undefined ? (input.is_featured ? 1 : 0) : Number(existing.is_featured),
      id
    );

    return this.findById(id);
  },

  remove(id: number) {
    const res = db.prepare('DELETE FROM movies WHERE id = ?').run(id);
    return res.changes > 0;
  },
};
