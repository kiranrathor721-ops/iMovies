import { Router } from 'express';
import { type AuthenticatedRequest, fetchUser } from '../middlewares/fetchUser.ts';
import { FavoriteModel } from '../models/favoriteModel.ts';

export const favoriteRoutes = Router();

favoriteRoutes.get('/', fetchUser, (req: AuthenticatedRequest, res) => {
  const movies = FavoriteModel.listDetailed(req.user!.id);
  const movieIds = FavoriteModel.listMovieIds(req.user!.id);
  return res.json({ movies, movieIds });
});

favoriteRoutes.post('/toggle', fetchUser, (req: AuthenticatedRequest, res) => {
  const movieId = Number(req.body?.movieId);
  if (!Number.isInteger(movieId) || movieId <= 0) {
    return res.status(400).json({ error: 'Invalid movie ID.' });
  }
  const result = FavoriteModel.toggle(req.user!.id, movieId);
  return res.json(result);
});
