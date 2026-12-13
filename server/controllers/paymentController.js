const crypto = require('crypto');
const mongoose = require('mongoose');
const Booking = require('../models/bookingModel');
const PaymentOrder = require('../models/paymentOrderModel');
const Show = require('../models/showModel');
const { getCleanShowSnapshot } = require('../wsHub');
const { computeSeatsBreakdown, createAtomicBooking } = require('./bookingController');

const ALLOWED_METHODS = ['UPI (GPay / PhonePe)', 'Credit / Debit Card', 'Net Banking'];

const RUNTIME_GATEWAY_SECRET =
  (process.env.RAZORPAY_KEY_SECRET && process.env.RAZORPAY_KEY_SECRET.trim()) ||
  crypto.randomBytes(32).toString('hex');

function isLiveRazorpayConfigured() {
  return Boolean(
    process.env.RAZORPAY_KEY_ID &&
      process.env.RAZORPAY_KEY_ID.trim() &&
      process.env.RAZORPAY_KEY_SECRET &&
      process.env.RAZORPAY_KEY_SECRET.trim()
  );
}

function signOrderPayload(orderId, paymentId) {
  return crypto
    .createHmac('sha256', RUNTIME_GATEWAY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

function safeHexEqual(a, b) {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

exports.getConfig = (_req, res) => {
  return res.json({
    mode: isLiveRazorpayConfigured() ? 'razorpay' : 'sandbox',
    currency: 'INR',
    convenienceFeePerSeat: 25,
    methods: ALLOWED_METHODS,
  });
};

exports.createOrder = async (req, res, next) => {
  try {
    const { showId, seats, sessionId } = req.body || {};
    if (typeof showId !== 'string' || !mongoose.Types.ObjectId.isValid(showId)) {
      return res.status(400).json({ error: 'Invalid showtime ID.' });
    }
    if (!Array.isArray(seats) || seats.length === 0) {
      return res.status(400).json({ error: 'Please select at least one seat.' });
    }

    const cleanSeats = Array.from(
      new Set(seats.map((s) => String(s).trim().toUpperCase()).filter((s) => /^[A-Z][0-9]{1,2}$/.test(s)))
    );
    if (cleanSeats.length === 0 || cleanSeats.length > 10) {
      return res.status(400).json({ error: 'Select between 1 and 10 valid seats.' });
    }

    const show = await Show.findById(showId);
    if (!show) {
      return res.status(404).json({ error: 'Selected showtime no longer exists.' });
    }

    for (const seat of cleanSeats) {
      const rowIndex = seat.charCodeAt(0) - 65;
      const colNum = Number(seat.slice(1));
      if (rowIndex < 0 || rowIndex >= show.rows_count || colNum < 1 || colNum > show.cols_count) {
        return res.status(400).json({ error: `Seat ${seat} is outside the auditorium layout.` });
      }
    }

    const cleanSessionId = typeof sessionId === 'string' && sessionId.trim() ? sessionId.trim() : `user-${req.user.id}`;
    const snapshot = await getCleanShowSnapshot(showId);
    for (const seat of cleanSeats) {
      if (snapshot.bookedSeats.includes(seat)) {
        return res.status(409).json({ error: `Seat ${seat} was already booked.` });
      }
      const lock = snapshot.lockedSeats.find((l) => l.seatId === seat);
      if (lock && lock.sessionId !== cleanSessionId) {
        return res.status(409).json({ error: `Seat ${seat} is currently held by another viewer.` });
      }
    }

    const breakdown = computeSeatsBreakdown(cleanSeats, show.price, show.vip_price);
    let orderId = `order_${crypto.randomBytes(7).toString('hex')}`;
    let provider = 'sandbox';

    if (isLiveRazorpayConfigured()) {
      const keyId = process.env.RAZORPAY_KEY_ID.trim();
      const keySecret = process.env.RAZORPAY_KEY_SECRET.trim();
      const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: Math.round(breakdown.total * 100),
          currency: 'INR',
          receipt: `rcpt_${showId}_${Date.now()}`,
        }),
      });

      if (!rzpRes.ok) {
        return res.status(502).json({ error: 'Payment gateway order initialization failed.' });
      }

      const rzpOrder = await rzpRes.json();
      orderId = rzpOrder.id;
      provider = 'razorpay';
    }

    await PaymentOrder.create({
      order_id: orderId,
      user_id: req.user.id,
      show_id: showId,
      seats: cleanSeats,
      session_id: cleanSessionId,
      amount: breakdown.total,
      currency: 'INR',
      provider,
      status: 'created',
    });

    return res.status(201).json({
      order: {
        orderId,
        provider,
        razorpayKeyId: provider === 'razorpay' ? process.env.RAZORPAY_KEY_ID.trim() : null,
        amount: breakdown.total,
        amountPaise: Math.round(breakdown.total * 100),
        subtotal: breakdown.subtotal,
        convenienceFee: breakdown.fee,
        currency: 'INR',
        seats: cleanSeats,
      },
    });
  } catch (err) {
    return next(err);
  }
};

exports.authorizeSandbox = async (req, res, next) => {
  try {
    const { orderId, method, details } = req.body || {};
    if (typeof orderId !== 'string' || !orderId.trim()) {
      return res.status(400).json({ error: 'Order ID is required.' });
    }

    const cleanMethod =
      typeof method === 'string' && ALLOWED_METHODS.includes(method) ? method : ALLOWED_METHODS[0];

    const order = await PaymentOrder.findOne({ order_id: orderId.trim() });
    if (!order || String(order.user_id) !== String(req.user.id)) {
      return res.status(404).json({ error: 'Payment order not found.' });
    }
    if (order.status !== 'created') {
      return res.status(400).json({ error: 'This payment order is already processed.' });
    }
    if (order.provider !== 'sandbox') {
      return res.status(400).json({ error: 'Use live Razorpay checkout for this order.' });
    }

    const safeDetails = typeof details === 'object' && details !== null ? details : {};
    if (cleanMethod === 'UPI (GPay / PhonePe)') {
      const upiId = typeof safeDetails.upiId === 'string' ? safeDetails.upiId.trim() : '';
      if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(upiId)) {
        return res.status(400).json({ error: 'Enter a valid UPI ID (example: kiran@okicici).' });
      }
    } else if (cleanMethod === 'Credit / Debit Card') {
      const cardNum = typeof safeDetails.cardNumber === 'string' ? safeDetails.cardNumber.replace(/\s+/g, '') : '';
      const expiry = typeof safeDetails.expiry === 'string' ? safeDetails.expiry.trim() : '';
      const cvv = typeof safeDetails.cvv === 'string' ? safeDetails.cvv.trim() : '';
      if (!/^\d{16}$/.test(cardNum)) {
        return res.status(400).json({ error: 'Enter a valid 16-digit card number.' });
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) {
        return res.status(400).json({ error: 'Enter card expiry in MM/YY format.' });
      }
      if (!/^\d{3,4}$/.test(cvv)) {
        return res.status(400).json({ error: 'Enter a valid 3 or 4 digit CVV.' });
      }
    } else if (cleanMethod === 'Net Banking') {
      if (typeof safeDetails.bank !== 'string' || safeDetails.bank.trim().length < 2) {
        return res.status(400).json({ error: 'Select your bank to authorize Net Banking.' });
      }
    }

    const paymentId = `pay_${crypto.randomBytes(7).toString('hex')}`;
    const signature = signOrderPayload(order.order_id, paymentId);

    return res.json({
      orderId: order.order_id,
      paymentId,
      signature,
    });
  } catch (err) {
    return next(err);
  }
};

exports.verifyAndFinalize = async (req, res, next) => {
  try {
    const { orderId, paymentId, signature, method } = req.body || {};
    if (typeof orderId !== 'string' || typeof paymentId !== 'string' || typeof signature !== 'string') {
      return res.status(400).json({ error: 'Order ID, payment ID, and signature are required.' });
    }

    const cleanMethod =
      typeof method === 'string' && ALLOWED_METHODS.includes(method) ? method : ALLOWED_METHODS[0];

    const order = await PaymentOrder.findOne({ order_id: orderId.trim() });
    if (!order || String(order.user_id) !== String(req.user.id)) {
      return res.status(404).json({ error: 'Payment order not found or unauthorized.' });
    }
    if (order.status === 'paid') {
      return res.status(400).json({ error: 'This payment order has already been completed.' });
    }

    const expectedSignature = signOrderPayload(order.order_id, paymentId.trim());
    if (!safeHexEqual(expectedSignature, signature.trim())) {
      order.status = 'failed';
      await order.save();
      return res.status(400).json({ error: 'Payment signature verification failed.' });
    }

    const booking = await createAtomicBooking({
      userId: order.user_id,
      showId: String(order.show_id),
      seats: order.seats,
      sessionId: order.session_id,
      paymentMethod: cleanMethod,
      externalTxRef: paymentId.trim(),
    });

    order.status = 'paid';
    order.gateway_payment_id = paymentId.trim();
    await order.save();

    return res.status(201).json({ booking });
  } catch (err) {
    return next(err);
  }
};

exports.getHistory = async (req, res, next) => {
  try {
    const bookings = await Booking.find({ user_id: req.user.id })
      .populate({ path: 'show_id', populate: { path: 'movie_id' } })
      .sort({ created_at: -1 })
      .lean();

    const transactions = bookings.map((b) => ({
      id: String(b._id),
      booking_id: String(b._id),
      booking_code: b.booking_code,
      booking_status: b.booking_status,
      transaction_ref: b.transaction_ref,
      amount: b.total_amount,
      method: b.payment_method,
      status: b.payment_status === 'refunded' ? 'refunded' : 'completed',
      paid_at: b.created_at,
      movie_title: b.show_id?.movie_id?.title || 'Film',
    }));

    return res.json({ transactions });
  } catch (err) {
    return next(err);
  }
};
