import { Router } from 'express';
import { fetchUser, requireAdmin } from '../middlewares/fetchUser.ts';
import { ShowModel } from '../models/showModel.ts';

export const showRoutes = Router();

showRoutes.get('/', (req, res) => {
  const movieId = req.query.movieId ? Number(req.query.movieId) : undefined;
  const theatreId = req.query.theatreId ? Number(req.query.theatreId) : undefined;
  const date = typeof req.query.date === 'string' && req.query.date.trim() ? req.query.date.trim() : undefined;

  const shows = ShowModel.list({ movieId, theatreId, date });
  return res.json({ shows });
});

showRoutes.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid showtime ID.' });
  }
  const show = ShowModel.findById(id);
  if (!show) {
    return res.status(404).json({ error: 'Showtime not found.' });
  }
  return res.json({ show });
});

showRoutes.post('/', fetchUser, requireAdmin, (req, res) => {
  const { movie_id, theatre_id, screen_name, show_date, show_time, price, vip_price, rows_count, cols_count } = req.body ?? {};
  if (!Number(movie_id) || !Number(theatre_id) || typeof show_date !== 'string' || typeof show_time !== 'string') {
    return res.status(400).json({ error: 'Movie, theater, date, and time are required.' });
  }
  const show = ShowModel.create({
    movie_id: Number(movie_id),
    theatre_id: Number(theatre_id),
    screen_name: typeof screen_name === 'string' && screen_name.trim() ? screen_name : 'Screen 1',
    show_date,
    show_time,
    price: Number(price) || 190,
    vip_price: Number(vip_price) || 320,
    rows_count: Number(rows_count) || 8,
    cols_count: Number(cols_count) || 10,
  });
  return res.status(201).json({ show });
});

showRoutes.delete('/:id', fetchUser, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid showtime ID.' });
  }
  const deleted = ShowModel.remove(id);
  if (!deleted) {
    return res.status(404).json({ error: 'Showtime not found.' });
  }
  return res.json({ deleted: true });
});
