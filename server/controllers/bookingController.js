const crypto = require('crypto');
const mongoose = require('mongoose');
const Booking = require('../models/bookingModel');
const Show = require('../models/showModel');
const { broadcastToShow, getCleanShowSnapshot } = require('../wsHub');

function computeSeatsBreakdown(seats, standardPrice, vipPrice) {
  let subtotal = 0;
  for (const seat of seats) {
    const rowLetter = seat.charAt(0).toUpperCase();
    const isVip = rowLetter === 'G' || rowLetter === 'H';
    subtotal += isVip ? vipPrice : standardPrice;
  }
  const fee = seats.length * 25;
  const total = Math.round(subtotal + fee);
  return { subtotal: Math.round(subtotal), fee, total };
}

function formatBookingDoc(b) {
  const show = b.show_id && typeof b.show_id === 'object' ? b.show_id : null;
  const movie = show && show.movie_id && typeof show.movie_id === 'object' ? show.movie_id : null;
  const theatre = show && show.theatre_id && typeof show.theatre_id === 'object' ? show.theatre_id : null;
  const seats = Array.isArray(b.seats) ? b.seats : [];

  return {
    id: String(b._id),
    booking_code: b.booking_code,
    user_id: String(b.user_id),
    show_id: show ? String(show._id) : String(b.show_id),
    seats,
    seats_json: JSON.stringify(seats),
    total_amount: b.total_amount,
    payment_method: b.payment_method,
    transaction_ref: b.transaction_ref,
    payment_status: b.payment_status,
    booking_status: b.booking_status,
    created_at: b.created_at,
    paid_at: b.created_at,
    show_date: show ? show.show_date : '',
    show_time: show ? show.show_time : '',
    screen_name: show ? show.screen_name : '',
    movie_id: movie ? String(movie._id) : '',
    movie_title: movie ? movie.title : 'Film',
    movie_poster: movie ? movie.poster_url : '',
    movie_duration: movie ? movie.duration_mins : 120,
    movie_format: movie ? movie.format_tags : '',
    theatre_name: theatre ? theatre.name : 'Cinema',
    theatre_location: theatre ? theatre.location : '',
    theatre_city: theatre ? theatre.city : 'Ujjain',
  };
}

async function createAtomicBooking({ userId, showId, seats, sessionId, paymentMethod, externalTxRef }) {
  if (!mongoose.Types.ObjectId.isValid(showId)) {
    const err = new Error('Invalid showtime ID.');
    err.statusCode = 400;
    throw err;
  }

  const cleanSeats = Array.from(
    new Set(seats.map((s) => String(s).trim().toUpperCase()).filter((s) => /^[A-Z][0-9]{1,2}$/.test(s)))
  );
  if (cleanSeats.length === 0 || cleanSeats.length > 10) {
    const err = new Error('Select between 1 and 10 valid seats.');
    err.statusCode = 400;
    throw err;
  }

  const show = await Show.findById(showId);
  if (!show) {
    const err = new Error('Selected showtime no longer exists.');
    err.statusCode = 404;
    throw err;
  }

  for (const seat of cleanSeats) {
    const rowIndex = seat.charCodeAt(0) - 65;
    const colNum = Number(seat.slice(1));
    if (rowIndex < 0 || rowIndex >= show.rows_count || colNum < 1 || colNum > show.cols_count) {
      const err = new Error(`Seat ${seat} is outside the auditorium layout.`);
      err.statusCode = 400;
      throw err;
    }
  }

  const snapshot = await getCleanShowSnapshot(showId);
  for (const seat of cleanSeats) {
    if (snapshot.bookedSeats.includes(seat)) {
      const err = new Error(`Seat ${seat} was already booked by another guest.`);
      err.statusCode = 409;
      throw err;
    }
    const lock = snapshot.lockedSeats.find((l) => l.seatId === seat);
    if (lock && lock.sessionId !== sessionId) {
      const err = new Error(`Seat ${seat} is currently held by another viewer.`);
      err.statusCode = 409;
      throw err;
    }
  }

  // Atomically claim the seats only if none of them are already in booked_seats
  const updatedShow = await Show.findOneAndUpdate(
    { _id: showId, booked_seats: { $nin: cleanSeats } },
    {
      $addToSet: { booked_seats: { $each: cleanSeats } },
      $pull: { locked_seats: { seatId: { $in: cleanSeats } } },
    },
    { new: true }
  );

  if (!updatedShow) {
    const err = new Error('One or more selected seats were just booked by another guest.');
    err.statusCode = 409;
    throw err;
  }

  const totalAmount = computeSeatsBreakdown(cleanSeats, updatedShow.price, updatedShow.vip_price).total;
  const bookingCode = `IMV-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const txRef =
    externalTxRef ||
    `PAY-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const created = await Booking.create({
    booking_code: bookingCode,
    user_id: userId,
    show_id: showId,
    seats: cleanSeats,
    total_amount: totalAmount,
    payment_method: paymentMethod,
    transaction_ref: txRef,
    payment_status: 'paid',
    booking_status: 'confirmed',
  });

  broadcastToShow(showId, {
    type: 'seats_booked',
    showId: String(showId),
    seats: cleanSeats,
  });

  const populated = await Booking.findById(created._id)
    .populate({ path: 'show_id', populate: [{ path: 'movie_id' }, { path: 'theatre_id' }] })
    .lean();

  return formatBookingDoc(populated);
}

exports.computeSeatsBreakdown = computeSeatsBreakdown;
exports.createAtomicBooking = createAtomicBooking;
exports.formatBookingDoc = formatBookingDoc;

exports.listMyBookings = async (req, res, next) => {
  try {
    const bookings = await Booking.find({ user_id: req.user.id })
      .populate({ path: 'show_id', populate: [{ path: 'movie_id' }, { path: 'theatre_id' }] })
      .sort({ created_at: -1 })
      .lean();

    return res.json({ bookings: bookings.map(formatBookingDoc) });
  } catch (err) {
    return next(err);
  }
};

exports.createBooking = async (req, res, next) => {
  try {
    const { showId, seats, sessionId, paymentMethod } = req.body || {};
    if (typeof showId !== 'string' || !mongoose.Types.ObjectId.isValid(showId)) {
      return res.status(400).json({ error: 'Invalid showtime ID.' });
    }
    if (!Array.isArray(seats) || seats.length === 0) {
      return res.status(400).json({ error: 'Please select at least one seat.' });
    }
    const allowedMethods = ['UPI (GPay / PhonePe)', 'Credit / Debit Card', 'Net Banking'];
    const method =
      typeof paymentMethod === 'string' && allowedMethods.includes(paymentMethod)
        ? paymentMethod
        : 'UPI (GPay / PhonePe)';

    const booking = await createAtomicBooking({
      userId: req.user.id,
      showId,
      seats,
      sessionId: typeof sessionId === 'string' ? sessionId : `user-${req.user.id}`,
      paymentMethod: method,
    });

    return res.status(201).json({ booking });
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
    if (!booking) {
      return res.status(404).json({ error: 'Booking not found.' });
    }
    if (req.user.role !== 'admin' && String(booking.user_id) !== String(req.user.id)) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    if (booking.booking_status === 'cancelled') {
      return res.status(400).json({ error: 'Booking is already cancelled.' });
    }

    booking.booking_status = 'cancelled';
    booking.payment_status = 'refunded';
    await booking.save();

    const updatedShow = await Show.findByIdAndUpdate(
      booking.show_id,
      { $pull: { booked_seats: { $in: booking.seats } } },
      { new: true }
    );

    if (updatedShow) {
      const snapshot = await getCleanShowSnapshot(updatedShow._id);
      broadcastToShow(String(updatedShow._id), {
        type: 'seat_state',
        showId: String(updatedShow._id),
        ...snapshot,
      });
    }

    const populated = await Booking.findById(booking._id)
      .populate({ path: 'show_id', populate: [{ path: 'movie_id' }, { path: 'theatre_id' }] })
      .lean();

    return res.json({ booking: formatBookingDoc(populated) });
  } catch (err) {
    return next(err);
  }
};

exports.rescheduleBooking = async (req, res, next) => {
  try {
    const bookingId = req.params.id;
    const newShowId = req.body?.newShowId;

    if (!mongoose.Types.ObjectId.isValid(bookingId) || typeof newShowId !== 'string' || !mongoose.Types.ObjectId.isValid(newShowId)) {
      return res.status(400).json({ error: 'Valid booking and showtime IDs are required.' });
    }

    const existing = await Booking.findById(bookingId);
    if (!existing) {
      return res.status(404).json({ error: 'Booking not found.' });
    }
    if (String(existing.user_id) !== String(req.user.id)) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    if (existing.booking_status === 'cancelled') {
      return res.status(400).json({ error: 'Cannot reschedule a cancelled ticket.' });
    }
    if (String(existing.show_id) === String(newShowId)) {
      return res.status(400).json({ error: 'Select a different showtime to reschedule.' });
    }

    const targetShow = await Show.findById(newShowId);
    if (!targetShow) {
      return res.status(404).json({ error: 'Target showtime not found.' });
    }

    const requestedSeats = existing.seats;
    const allSeatsFree = requestedSeats.every((s) => !targetShow.booked_seats.includes(s));
    let assignedSeats = requestedSeats;

    if (!allSeatsFree) {
      const candidates = [];
      for (let r = 0; r < targetShow.rows_count; r++) {
        for (let c = 1; c <= targetShow.cols_count; c++) {
          const code = `${String.fromCharCode(65 + r)}${c}`;
          if (!targetShow.booked_seats.includes(code)) {
            candidates.push(code);
            if (candidates.length === requestedSeats.length) break;
          }
        }
        if (candidates.length === requestedSeats.length) break;
      }
      if (candidates.length < requestedSeats.length) {
        return res.status(409).json({ error: 'Not enough seats available on the selected showtime.' });
      }
      assignedSeats = candidates;
    }

    // Atomically reserve assigned seats on target show
    const reservedTarget = await Show.findOneAndUpdate(
      { _id: newShowId, booked_seats: { $nin: assignedSeats } },
      { $addToSet: { booked_seats: { $each: assignedSeats } } },
      { new: true }
    );
    if (!reservedTarget) {
      return res.status(409).json({ error: 'Selected seats on the new showtime were just taken. Please retry.' });
    }

    const oldShowId = existing.show_id;
    await Show.findByIdAndUpdate(oldShowId, { $pull: { booked_seats: { $in: existing.seats } } });

    existing.show_id = newShowId;
    existing.seats = assignedSeats;
    existing.booking_status = 'rescheduled';
    await existing.save();

    const [oldSnap, newSnap] = await Promise.all([
      getCleanShowSnapshot(oldShowId),
      getCleanShowSnapshot(newShowId),
    ]);
    broadcastToShow(String(oldShowId), { type: 'seat_state', showId: String(oldShowId), ...oldSnap });
    broadcastToShow(String(newShowId), { type: 'seat_state', showId: String(newShowId), ...newSnap });

    const populated = await Booking.findById(existing._id)
      .populate({ path: 'show_id', populate: [{ path: 'movie_id' }, { path: 'theatre_id' }] })
      .lean();

    return res.json({ booking: formatBookingDoc(populated) });
  } catch (err) {
    return next(err);
  }
};
