const mongoose = require('mongoose');
const Movie = require('../models/movieModel');
const Review = require('../models/reviewModel');

exports.listByMovie = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.movieId)) {
      return res.status(400).json({ error: 'Invalid movie ID.' });
    }

    const reviews = await Review.find({ movie_id: req.params.movieId, status: 'approved' })
      .populate('user_id', 'name')
      .sort({ created_at: -1 })
      .lean();

    return res.json({
      reviews: reviews.map((r) => ({
        id: String(r._id),
        user_id: String(r.user_id?._id || r.user_id),
        movie_id: String(r.movie_id),
        rating: r.rating,
        comment: r.comment,
        status: r.status,
        created_at: r.created_at,
        author_name: r.user_id?.name || 'Guest',
      })),
    });
  } catch (err) {
    return next(err);
  }
};

exports.createReview = async (req, res, next) => {
  try {
    const { movieId, rating, comment } = req.body || {};
    if (typeof movieId !== 'string' || !mongoose.Types.ObjectId.isValid(movieId)) {
      return res.status(400).json({ error: 'Invalid movie ID.' });
    }
    if (typeof comment !== 'string' || !comment.trim()) {
      return res.status(400).json({ error: 'Review comment is required.' });
    }

    const movieExists = await Movie.exists({ _id: movieId });
    if (!movieExists) {
      return res.status(404).json({ error: 'Movie not found.' });
    }

    const numericRating = Math.min(5, Math.max(1, Math.round(Number(rating) || 5)));
    const created = await Review.create({
      user_id: req.user.id,
      movie_id: movieId,
      rating: numericRating,
      comment: comment.trim(),
      status: 'approved',
    });

    const populated = await Review.findById(created._id).populate('user_id', 'name').lean();
    return res.status(201).json({
      review: {
        id: String(populated._id),
        user_id: String(populated.user_id?._id || req.user.id),
        movie_id: String(populated.movie_id),
        rating: populated.rating,
        comment: populated.comment,
        status: populated.status,
        created_at: populated.created_at,
        author_name: populated.user_id?.name || req.user.name,
      },
    });
  } catch (err) {
    return next(err);
  }
};
