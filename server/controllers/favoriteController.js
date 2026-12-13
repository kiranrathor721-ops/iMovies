const mongoose = require('mongoose');
const Favorite = require('../models/favoriteModel');
const Movie = require('../models/movieModel');

exports.listFavorites = async (req, res, next) => {
  try {
    const favorites = await Favorite.find({ user_id: req.user.id })
      .populate('movie_id')
      .sort({ created_at: -1 })
      .lean();

    const movies = favorites
      .filter((f) => f.movie_id)
      .map((f) => ({
        ...f.movie_id,
        id: String(f.movie_id._id),
        is_featured: f.movie_id.is_featured ? 1 : 0,
      }));
    const movieIds = movies.map((m) => m.id);

    return res.json({ movies, movieIds });
  } catch (err) {
    return next(err);
  }
};

exports.toggleFavorite = async (req, res, next) => {
  try {
    const movieId = req.body?.movieId;
    if (typeof movieId !== 'string' || !mongoose.Types.ObjectId.isValid(movieId)) {
      return res.status(400).json({ error: 'Invalid movie ID.' });
    }

    const movieExists = await Movie.exists({ _id: movieId });
    if (!movieExists) {
      return res.status(404).json({ error: 'Movie not found.' });
    }

    const existing = await Favorite.findOne({ user_id: req.user.id, movie_id: movieId });
    let isFavorite = false;
    if (existing) {
      await Favorite.deleteOne({ _id: existing._id });
      isFavorite = false;
    } else {
      await Favorite.create({ user_id: req.user.id, movie_id: movieId });
      isFavorite = true;
    }

    const all = await Favorite.find({ user_id: req.user.id }).select('movie_id').lean();
    return res.json({
      isFavorite,
      movieIds: all.map((f) => String(f.movie_id)),
    });
  } catch (err) {
    return next(err);
  }
};
