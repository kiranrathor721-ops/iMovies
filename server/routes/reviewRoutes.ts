import { Router } from 'express';
import { type AuthenticatedRequest, fetchUser } from '../middlewares/fetchUser.ts';
import { ReviewModel } from '../models/reviewModel.ts';

export const reviewRoutes = Router();

reviewRoutes.get('/movie/:movieId', (req, res) => {
  const movieId = Number(req.params.movieId);
  if (!Number.isInteger(movieId) || movieId <= 0) {
    return res.status(400).json({ error: 'Invalid movie ID.' });
  }
  return res.json({ reviews: ReviewModel.listByMovie(movieId) });
});

reviewRoutes.post('/', fetchUser, (req: AuthenticatedRequest, res) => {
  const { movieId, rating, comment } = req.body ?? {};
  const parsedMovieId = Number(movieId);
  if (!Number.isInteger(parsedMovieId) || parsedMovieId <= 0) {
    return res.status(400).json({ error: 'Invalid movie ID.' });
  }
  if (typeof comment !== 'string') {
    return res.status(400).json({ error: 'Review comment is required.' });
  }
  try {
    const review = ReviewModel.create({
      userId: req.user!.id,
      movieId: parsedMovieId,
      rating: Number(rating) || 5,
      comment,
    });
    return res.status(201).json({ review });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to post review.';
    return res.status(400).json({ error: message });
  }
});
