const mongoose = require('mongoose');
const Movie = require('../models/movieModel');
const Review = require('../models/reviewModel');
const Show = require('../models/showModel');

function isSafeMediaUrl(url) {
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

exports.listMovies = async (req, res, next) => {
  try {
    const filter = {};
    if (typeof req.query.genre === 'string' && req.query.genre !== 'All') {
      filter.genre = req.query.genre;
    }
    if (typeof req.query.language === 'string' && req.query.language !== 'All') {
      filter.language = req.query.language;
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const regex = new RegExp(req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ title: regex }, { director: regex }, { cast_list: regex }];
    }

    const movies = await Movie.find(filter).sort({ is_featured: -1, created_at: 1 }).lean();
    const enriched = await Promise.all(
      movies.map(async (m) => {
        const [show_count, reviews] = await Promise.all([
          Show.countDocuments({ movie_id: m._id }),
          Review.find({ movie_id: m._id, status: 'approved' }).select('rating').lean(),
        ]);
        const user_rating =
          reviews.length > 0
            ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10
            : null;
        return {
          ...m,
          id: String(m._id),
          is_featured: m.is_featured ? 1 : 0,
          show_count,
          user_rating,
          review_count: reviews.length,
        };
      })
    );

    return res.json({ movies: enriched });
  } catch (err) {
    return next(err);
  }
};

exports.getMovieById = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid movie ID.' });
    }
    const movie = await Movie.findById(req.params.id).lean();
    if (!movie) return res.status(404).json({ error: 'Movie not found.' });

    const reviews = await Review.find({ movie_id: movie._id, status: 'approved' }).select('rating').lean();
    const user_rating =
      reviews.length > 0
        ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10
        : null;

    return res.json({
      movie: {
        ...movie,
        id: String(movie._id),
        is_featured: movie.is_featured ? 1 : 0,
        user_rating,
        review_count: reviews.length,
      },
    });
  } catch (err) {
    return next(err);
  }
};

exports.createMovie = async (req, res, next) => {
  try {
    const body = req.body || {};
    if (typeof body.title !== 'string' || !body.title.trim()) {
      return res.status(400).json({ error: 'Movie title is required.' });
    }
    if (!isSafeMediaUrl(body.poster_url) || !isSafeMediaUrl(body.backdrop_url)) {
      return res.status(400).json({ error: 'Invalid poster or backdrop URL scheme.' });
    }

    const movie = await Movie.create({
      title: body.title.trim(),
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
      is_featured: Boolean(body.is_featured),
    });

    return res.status(201).json({ movie: { ...movie.toObject(), id: String(movie._id) } });
  } catch (err) {
    return next(err);
  }
};

exports.deleteMovie = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid movie ID.' });
    }
    await Show.deleteMany({ movie_id: req.params.id });
    const removed = await Movie.findByIdAndDelete(req.params.id);
    if (!removed) return res.status(404).json({ error: 'Movie not found.' });
    return res.json({ deleted: true });
  } catch (err) {
    return next(err);
  }
};
