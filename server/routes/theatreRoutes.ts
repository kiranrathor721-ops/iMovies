import { Router } from 'express';
import { fetchUser, requireAdmin } from '../middlewares/fetchUser.ts';
import { TheatreModel } from '../models/theatreModel.ts';

export const theatreRoutes = Router();

theatreRoutes.get('/', (_req, res) => {
  return res.json({ theatres: TheatreModel.list() });
});

theatreRoutes.post('/', fetchUser, requireAdmin, (req, res) => {
  const { name, location, city, screens_count, amenities } = req.body ?? {};
  if (typeof name !== 'string' || !name.trim() || typeof location !== 'string' || !location.trim() || typeof city !== 'string' || !city.trim()) {
    return res.status(400).json({ error: 'Name, location, and city are required.' });
  }
  const theatre = TheatreModel.create({
    name,
    location,
    city,
    screens_count: Number(screens_count) || 4,
    amenities: typeof amenities === 'string' && amenities.trim() ? amenities : 'Dolby Digital, Reserved Seating',
  });
  return res.status(201).json({ theatre });
});

theatreRoutes.delete('/:id', fetchUser, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid theatre ID.' });
  }
  const deleted = TheatreModel.remove(id);
  if (!deleted) {
    return res.status(404).json({ error: 'Theatre not found.' });
  }
  return res.json({ deleted: true });
});
