const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const mongoose = require('mongoose');
const Admin = require('../models/adminModel');
const Booking = require('../models/bookingModel');
const Movie = require('../models/movieModel');
const Review = require('../models/reviewModel');
const Show = require('../models/showModel');
const Theatre = require('../models/theatreModel');
const User = require('../models/userModel');
const { signAuthToken } = require('../middlewares/fetchUser');
const { broadcastToShow } = require('../wsHub');

function safeCompareSecret(a, b) {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

exports.getStatus = async (_req, res, next) => {
  try {
    const adminCount = await User.countDocuments({ role: 'admin' });
    const envPasscodeConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim());
    return res.json({
      needsBootstrap: adminCount === 0 && !envPasscodeConfigured,
      hasAdminAccount: adminCount > 0,
      envPasscodeConfigured,
    });
  } catch (err) {
    return next(err);
  }
};

exports.bootstrap = async (req, res, next) => {
  try {
    const { name, email, password } = req.body || {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Admin name must be at least 2 characters.' });
    }
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ error: 'Valid email address is required.' });
    }
    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'Admin password must be at least 8 characters.' });
    }

    const adminCount = await User.countDocuments({ role: 'admin' });
    const envPasscodeConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim());
    if (adminCount > 0 || envPasscodeConfigured) {
      return res.status(409).json({ error: 'Admin setup has already been claimed or configured.' });
    }

    const existing = await User.findOne({ email: email.trim().toLowerCase() });
    if (existing) {
      return res.status(409).json({ error: 'An account with that email already exists.' });
    }

    const password_hash = bcrypt.hashSync(password, 10);
    const adminUser = await User.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password_hash,
      role: 'admin',
    });

    await Admin.create({
      name: adminUser.name,
      email: adminUser.email,
      password_hash,
    });

    const token = signAuthToken({
      id: String(adminUser._id),
      name: adminUser.name,
      email: adminUser.email,
      role: 'admin',
    });

    return res.status(201).json({
      token,
      user: {
        id: String(adminUser._id),
        name: adminUser.name,
        email: adminUser.email,
        role: 'admin',
      },
    });
  } catch (err) {
    return next(err);
  }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password, passcode } = req.body || {};

    if (typeof passcode === 'string' && passcode.trim()) {
      const configured = process.env.ADMIN_PASSCODE ? process.env.ADMIN_PASSCODE.trim() : '';
      if (!configured || !safeCompareSecret(passcode.trim(), configured)) {
        return res.status(401).json({ error: 'Invalid admin passcode.' });
      }
      let adminUser = await User.findOne({ role: 'admin' });
      if (!adminUser) {
        adminUser = await User.create({
          name: 'Cinema Administrator',
          email: 'admin@imovies.local',
          password_hash: bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10),
          role: 'admin',
        });
      }
      const token = signAuthToken({
        id: String(adminUser._id),
        name: adminUser.name,
        email: adminUser.email,
        role: 'admin',
      });
      return res.json({
        token,
        user: {
          id: String(adminUser._id),
          name: adminUser.name,
          email: adminUser.email,
          role: 'admin',
        },
      });
    }

    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Admin email and password are required.' });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase(), role: 'admin' });
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid administrator credentials.' });
    }

    const token = signAuthToken({
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: 'admin',
    });

    return res.json({
      token,
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: 'admin',
      },
    });
  } catch (err) {
    return next(err);
  }
};

exports.getOverview = async (_req, res, next) => {
  try {
    const [movieCount, theatreCount, showCount, customerCount, activeBookings, reviewCount, paidBookings, movies] =
      await Promise.all([
        Movie.countDocuments(),
        Theatre.countDocuments(),
        Show.countDocuments(),
        User.countDocuments({ role: 'user' }),
        Booking.countDocuments({ booking_status: { $ne: 'cancelled' } }),
        Review.countDocuments(),
        Booking.find({ booking_status: { $ne: 'cancelled' }, payment_status: 'paid' }).populate('show_id'),
        Movie.find().lean(),
      ]);

    const grossRevenue = paidBookings.reduce((sum, b) => sum + b.total_amount, 0);

    const revenueMap = new Map();
    for (const m of movies) {
      revenueMap.set(String(m._id), { id: String(m._id), title: m.title, bookingsCount: 0, revenue: 0 });
    }

    for (const b of paidBookings) {
      if (b.show_id && b.show_id.movie_id) {
        const entry = revenueMap.get(String(b.show_id.movie_id));
        if (entry) {
          entry.bookingsCount += 1;
          entry.revenue += b.total_amount;
        }
      }
    }

    return res.json({
      totals: {
        movieCount,
        theatreCount,
        showCount,
        customerCount,
        activeBookings,
        grossRevenue,
        reviewCount,
      },
      revenueByMovie: Array.from(revenueMap.values()).sort((a, b) => b.revenue - a.revenue),
    });
  } catch (err) {
    return next(err);
  }
};

exports.getUsers = async (_req, res, next) => {
  try {
    const users = await User.find().select('-password_hash').sort({ created_at: -1 }).lean();
    const counts = await Booking.aggregate([{ $group: { _id: '$user_id', count: { $sum: 1 } } }]);
    const countMap = new Map(counts.map((c) => [String(c._id), c.count]));

    return res.json({
      users: users.map((u) => ({
        id: String(u._id),
        name: u.name,
        email: u.email,
        phone: u.phone,
        role: u.role,
        created_at: u.created_at,
        bookings_count: countMap.get(String(u._id)) || 0,
      })),
    });
  } catch (err) {
    return next(err);
  }
};

exports.getBookings = async (_req, res, next) => {
  try {
    const bookings = await Booking.find()
      .populate({ path: 'show_id', populate: [{ path: 'movie_id' }, { path: 'theatre_id' }] })
      .populate('user_id', 'name email')
      .sort({ created_at: -1 })
      .lean();

    return res.json({
      bookings: bookings.map((b) => ({
        id: String(b._id),
        booking_code: b.booking_code,
        seats_json: JSON.stringify(b.seats),
        total_amount: b.total_amount,
        payment_method: b.payment_method,
        payment_status: b.payment_status,
        booking_status: b.booking_status,
        transaction_ref: b.transaction_ref,
        show_date: b.show_id?.show_date || '',
        show_time: b.show_id?.show_time || '',
        screen_name: b.show_id?.screen_name || '',
        movie_title: b.show_id?.movie_id?.title || 'Film',
        theatre_name: b.show_id?.theatre_id?.name || 'Cinema',
        user_name: b.user_id?.name || '',
        user_email: b.user_id?.email || '',
      })),
    });
  } catch (err) {
    return next(err);
  }
};

exports.cancelBooking = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid booking ID.' });
    }
    const booking = await Booking.findById(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Booking not found.' });
    if (booking.booking_status === 'cancelled') {
      return res.status(400).json({ error: 'Booking is already cancelled.' });
    }

    booking.booking_status = 'cancelled';
    booking.payment_status = 'refunded';
    await booking.save();

    const show = await Show.findById(booking.show_id);
    if (show) {
      show.booked_seats = show.booked_seats.filter((s) => !booking.seats.includes(s));
      await show.save();
      broadcastToShow(String(show._id), {
        type: 'seat_state',
        showId: String(show._id),
        bookedSeats: show.booked_seats,
        lockedSeats: show.locked_seats,
      });
    }

    return res.json({ booking });
  } catch (err) {
    return next(err);
  }
};

exports.getReviews = async (_req, res, next) => {
  try {
    const reviews = await Review.find()
      .populate('user_id', 'name email')
      .populate('movie_id', 'title')
      .sort({ created_at: -1 })
      .lean();

    return res.json({
      reviews: reviews.map((r) => ({
        id: String(r._id),
        rating: r.rating,
        comment: r.comment,
        status: r.status,
        created_at: r.created_at,
        author_name: r.user_id?.name || 'Guest',
        author_email: r.user_id?.email || '',
        movie_title: r.movie_id?.title || '',
      })),
    });
  } catch (err) {
    return next(err);
  }
};

exports.updateReviewStatus = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid review ID.' });
    }
    const { status } = req.body || {};
    if (status !== 'approved' && status !== 'hidden') {
      return res.status(400).json({ error: 'Invalid review status.' });
    }
    const review = await Review.findByIdAndUpdate(req.params.id, { status }, { new: true });
    if (!review) return res.status(404).json({ error: 'Review not found.' });
    return res.json({ review });
  } catch (err) {
    return next(err);
  }
};

exports.deleteReview = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid review ID.' });
    }
    await Review.findByIdAndDelete(req.params.id);
    return res.json({ deleted: true });
  } catch (err) {
    return next(err);
  }
};
