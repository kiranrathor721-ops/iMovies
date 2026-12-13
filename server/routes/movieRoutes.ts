import { Router } from 'express';
import { fetchUser, requireAdmin } from '../middlewares/fetchUser.ts';
import { MovieModel } from '../models/movieModel.ts';

export const movieRoutes = Router();

function isSafeMediaUrl(url: unknown): boolean {
  if (typeof url !== 'string' || !url.trim()) return true;
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

movieRoutes.get('/', (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search : undefined;
  const genre = typeof req.query.genre === 'string' ? req.query.genre : undefined;
  const language = typeof req.query.language === 'string' ? req.query.language : undefined;

  const movies = MovieModel.list({ search, genre, language });
  return res.json({ movies });
});

movieRoutes.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid movie ID.' });
  }
  const movie = MovieModel.findById(id);
  if (!movie) {
    return res.status(404).json({ error: 'Movie not found.' });
  }
  return res.json({ movie });
});

movieRoutes.post('/', fetchUser, requireAdmin, (req, res) => {
  const body = req.body ?? {};
  if (typeof body.title !== 'string' || !body.title.trim()) {
    return res.status(400).json({ error: 'Movie title is required.' });
  }
  if (!isSafeMediaUrl(body.poster_url) || !isSafeMediaUrl(body.backdrop_url)) {
    return res.status(400).json({ error: 'Poster and backdrop URLs must use http(s) or relative paths.' });
  }

  const movie = MovieModel.create({
    title: body.title,
    synopsis:
      typeof body.synopsis === 'string' && body.synopsis.trim()
        ? body.synopsis.trim()
        : 'Now showing in select theaters.',
    genre: typeof body.genre === 'string' && body.genre.trim() ? body.genre.trim() : 'Drama',
    language: typeof body.language === 'string' && body.language.trim() ? body.language.trim() : 'Hindi',
    duration_mins: Number(body.duration_mins) || 120,
    cast_list:
      typeof body.cast_list === 'string' && body.cast_list.trim() ? body.cast_list.trim() : 'Ensemble Cast',
    director:
      typeof body.director === 'string' && body.director.trim() ? body.director.trim() : 'Staff Director',
    release_date:
      typeof body.release_date === 'string' && body.release_date.trim()
        ? body.release_date.trim()
        : new Date().toISOString().split('T')[0],
    rating: Number(body.rating) || 8.2,
    poster_url:
      typeof body.poster_url === 'string' && body.poster_url.trim()
        ? body.poster_url.trim()
        : '/src/assets/images/poster_solaris_drift_1796446723457.jpg',
    backdrop_url: typeof body.backdrop_url === 'string' ? body.backdrop_url.trim() : '',
    format_tags:
      typeof body.format_tags === 'string' && body.format_tags.trim()
        ? body.format_tags.trim()
        : '4K Laser · Dolby Atmos',
    is_featured: body.is_featured ? 1 : 0,
  });

  return res.status(201).json({ movie });
});

movieRoutes.put('/:id', fetchUser, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid movie ID.' });
  }
  const body = req.body ?? {};
  if (!isSafeMediaUrl(body.poster_url) || !isSafeMediaUrl(body.backdrop_url)) {
    return res.status(400).json({ error: 'Invalid media URL scheme.' });
  }

  const updated = MovieModel.update(id, body);
  if (!updated) {
    return res.status(404).json({ error: 'Movie not found.' });
  }
  return res.json({ movie: updated });
});

movieRoutes.delete('/:id', fetchUser, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid movie ID.' });
  }
  const removed = MovieModel.remove(id);
  if (!removed) {
    return res.status(404).json({ error: 'Movie not found.' });
  }
  return res.json({ deleted: true });
});
