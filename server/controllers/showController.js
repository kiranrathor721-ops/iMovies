const mongoose = require('mongoose');
const Show = require('../models/showModel');
const Movie = require('../models/movieModel');
const Theatre = require('../models/theatreModel');
const { getCleanShowSnapshot } = require('../wsHub');

function formatShowDoc(s) {
  const movie = s.movie_id && typeof s.movie_id === 'object' ? s.movie_id : null;
  const theatre = s.theatre_id && typeof s.theatre_id === 'object' ? s.theatre_id : null;
  const rowsCount = Number(s.rows_count) || 8;
  const colsCount = Number(s.cols_count) || 10;
  const totalSeats = rowsCount * colsCount;
  const bookedSeats = Array.isArray(s.booked_seats) ? s.booked_seats : [];
  const now = Date.now();
  const lockedSeats = Array.isArray(s.locked_seats)
    ? s.locked_seats.filter((l) => l.expiresAt > now)
    : [];

  return {
    id: String(s._id),
    movie_id: movie ? String(movie._id) : String(s.movie_id),
    theatre_id: theatre ? String(theatre._id) : String(s.theatre_id),
    screen_name: s.screen_name,
    show_date: s.show_date,
    show_time: s.show_time,
    price: s.price,
    vip_price: s.vip_price,
    rows_count: rowsCount,
    cols_count: colsCount,
    total_seats: totalSeats,
    booked_count: bookedSeats.length,
    available_seats: Math.max(0, totalSeats - bookedSeats.length),
    booked_seats: bookedSeats,
    locked_seats: lockedSeats,
    movie_title: movie ? movie.title : '',
    movie_poster: movie ? movie.poster_url : '',
    movie_duration: movie ? movie.duration_mins : 120,
    movie_genre: movie ? movie.genre : '',
    movie_language: movie ? movie.language : '',
    movie_format: movie ? movie.format_tags : '',
    theatre_name: theatre ? theatre.name : '',
    theatre_location: theatre ? theatre.location : '',
    theatre_city: theatre ? theatre.city : 'Ujjain',
    theatre_amenities: theatre ? theatre.amenities : '',
  };
}

exports.listShows = async (req, res, next) => {
  try {
    const filter = {};
    if (typeof req.query.movieId === 'string' && req.query.movieId.trim()) {
      if (!mongoose.Types.ObjectId.isValid(req.query.movieId.trim())) {
        return res.status(400).json({ error: 'Invalid movie ID.' });
      }
      filter.movie_id = req.query.movieId.trim();
    }
    if (typeof req.query.theatreId === 'string' && req.query.theatreId.trim()) {
      if (!mongoose.Types.ObjectId.isValid(req.query.theatreId.trim())) {
        return res.status(400).json({ error: 'Invalid theatre ID.' });
      }
      filter.theatre_id = req.query.theatreId.trim();
    }
    if (typeof req.query.date === 'string' && req.query.date.trim()) {
      filter.show_date = req.query.date.trim();
    }

    const shows = await Show.find(filter)
      .populate('movie_id')
      .populate('theatre_id')
      .sort({ show_date: 1, show_time: 1 })
      .lean();

    return res.json({ shows: shows.map(formatShowDoc) });
  } catch (err) {
    return next(err);
  }
};

exports.getShowById = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid showtime ID.' });
    }
    await getCleanShowSnapshot(req.params.id);
    const show = await Show.findById(req.params.id)
      .populate('movie_id')
      .populate('theatre_id')
      .lean();

    if (!show) {
      return res.status(404).json({ error: 'Showtime not found.' });
    }

    return res.json({ show: formatShowDoc(show) });
  } catch (err) {
    return next(err);
  }
};

exports.createShow = async (req, res, next) => {
  try {
    const { movie_id, theatre_id, screen_name, show_date, show_time, price, vip_price, rows_count, cols_count } =
      req.body || {};

    if (
      typeof movie_id !== 'string' ||
      !mongoose.Types.ObjectId.isValid(movie_id) ||
      typeof theatre_id !== 'string' ||
      !mongoose.Types.ObjectId.isValid(theatre_id) ||
      typeof show_date !== 'string' ||
      !show_date.trim() ||
      typeof show_time !== 'string' ||
      !show_time.trim()
    ) {
      return res.status(400).json({ error: 'Movie, theater, date, and time are required.' });
    }

    const [movie, theatre] = await Promise.all([
      Movie.findById(movie_id).select('_id'),
      Theatre.findById(theatre_id).select('_id'),
    ]);
    if (!movie || !theatre) {
      return res.status(404).json({ error: 'Selected movie or theater does not exist.' });
    }

    const created = await Show.create({
      movie_id,
      theatre_id,
      screen_name: typeof screen_name === 'string' && screen_name.trim() ? screen_name.trim() : 'Audi 1',
      show_date: show_date.trim(),
      show_time: show_time.trim(),
      price: Math.max(50, Number(price) || 190),
      vip_price: Math.max(50, Number(vip_price) || 320),
      rows_count: Math.min(12, Math.max(5, Number(rows_count) || 8)),
      cols_count: Math.min(14, Math.max(6, Number(cols_count) || 10)),
    });

    const populated = await Show.findById(created._id).populate('movie_id').populate('theatre_id').lean();
    return res.status(201).json({ show: formatShowDoc(populated) });
  } catch (err) {
    return next(err);
  }
};

exports.deleteShow = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid showtime ID.' });
    }
    const removed = await Show.findByIdAndDelete(req.params.id);
    if (!removed) {
      return res.status(404).json({ error: 'Showtime not found.' });
    }
    return res.json({ deleted: true });
  } catch (err) {
    return next(err);
  }
};
