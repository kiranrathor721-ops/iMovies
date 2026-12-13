import crypto from 'crypto';
import { db } from '../db.ts';
import { getShowSeatSnapshot } from '../wsHub.ts';
import { BookingModel, computeSeatsBreakdown } from './bookingModel.ts';

const RUNTIME_GATEWAY_SECRET =
  process.env.RAZORPAY_KEY_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

export function isLiveRazorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim());
}

function signOrderPayload(orderId: string, paymentId: string): string {
  return crypto
    .createHmac('sha256', RUNTIME_GATEWAY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

function safeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export const PaymentModel = {
  async createOrder(input: {
    userId: number;
    showId: number;
    seats: string[];
    sessionId: string;
  }) {
    const cleanSeats = Array.from(
      new Set(input.seats.map((s) => s.trim().toUpperCase()).filter((s) => /^[A-Z][0-9]{1,2}$/.test(s)))
    );

    if (cleanSeats.length === 0 || cleanSeats.length > 10) {
      throw new Error('Select between 1 and 10 valid seats.');
    }

    const show = db.prepare('SELECT * FROM shows WHERE id = ?').get(input.showId) as
      | { id: number; price: number; vip_price: number; rows_count: number; cols_count: number }
      | undefined;

    if (!show) {
      throw new Error('Selected showtime no longer exists.');
    }

    for (const seat of cleanSeats) {
      const rowIndex = seat.charCodeAt(0) - 65;
      const colNum = Number(seat.slice(1));
      if (rowIndex < 0 || rowIndex >= show.rows_count || colNum < 1 || colNum > show.cols_count) {
        throw new Error(`Seat ${seat} is outside the auditorium layout.`);
      }
    }

    const snapshot = getShowSeatSnapshot(input.showId);
    for (const seat of cleanSeats) {
      if (snapshot.bookedSeats.includes(seat)) {
        throw new Error(`Seat ${seat} was already booked.`);
      }
      const lock = snapshot.lockedSeats.find((l) => l.seatId === seat);
      if (lock && lock.sessionId !== input.sessionId) {
        throw new Error(`Seat ${seat} is currently held by another viewer.`);
      }
    }

    const breakdown = computeSeatsBreakdown(cleanSeats, show.price, show.vip_price);
    let orderId = `order_${crypto.randomBytes(7).toString('hex')}`;
    let provider: 'razorpay' | 'sandbox' = 'sandbox';

    // If live Razorpay credentials are configured, create a real Razorpay order
    if (isLiveRazorpayConfigured()) {
      const keyId = process.env.RAZORPAY_KEY_ID!.trim();
      const keySecret = process.env.RAZORPAY_KEY_SECRET!.trim();
      const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: Math.round(breakdown.total * 100), // paise
          currency: 'INR',
          receipt: `rcpt_${input.showId}_${Date.now()}`,
        }),
      });

      if (!rzpRes.ok) {
        throw new Error('Payment gateway order initialization failed.');
      }

      const rzpOrder = (await rzpRes.json()) as { id: string };
      orderId = rzpOrder.id;
      provider = 'razorpay';
    }

    db.prepare(`
      INSERT INTO payment_orders (order_id, user_id, show_id, seats_json, session_id, amount, currency, provider, status)
      VALUES (?, ?, ?, ?, ?, ?, 'INR', ?, 'created')
    `).run(orderId, input.userId, input.showId, JSON.stringify(cleanSeats), input.sessionId, breakdown.total, provider);

    return {
      orderId,
      provider,
      razorpayKeyId: provider === 'razorpay' ? process.env.RAZORPAY_KEY_ID!.trim() : null,
      amount: breakdown.total,
      amountPaise: Math.round(breakdown.total * 100),
      subtotal: breakdown.subtotal,
      convenienceFee: breakdown.fee,
      currency: 'INR',
      seats: cleanSeats,
    };
  },

  authorizeSandboxPayment(input: {
    userId: number;
    orderId: string;
    method: string;
    details?: Record<string, string>;
  }) {
    const order = db
      .prepare('SELECT * FROM payment_orders WHERE order_id = ?')
      .get(input.orderId) as
      | { id: number; order_id: string; user_id: number; status: string; provider: string }
      | undefined;

    if (!order || order.user_id !== input.userId) {
      throw new Error('Payment order not found.');
    }
    if (order.status !== 'created') {
      throw new Error('This payment order is already processed.');
    }
    if (order.provider !== 'sandbox') {
      throw new Error('Use live Razorpay checkout for this order.');
    }

    // Validate gateway instrument details
    const details = input.details || {};
    if (input.method === 'UPI (GPay / PhonePe)') {
      const upiId = (details.upiId || '').trim();
      if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(upiId)) {
        throw new Error('Enter a valid UPI ID (example: kiran@okicici).');
      }
    } else if (input.method === 'Credit / Debit Card') {
      const cardNum = (details.cardNumber || '').replace(/\s+/g, '');
      const expiry = (details.expiry || '').trim();
      const cvv = (details.cvv || '').trim();
      if (!/^\d{16}$/.test(cardNum)) {
        throw new Error('Enter a valid 16-digit card number.');
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) {
        throw new Error('Enter card expiry in MM/YY format.');
      }
      if (!/^\d{3,4}$/.test(cvv)) {
        throw new Error('Enter a valid 3 or 4 digit CVV.');
      }
    } else if (input.method === 'Net Banking') {
      if (!details.bank || details.bank.trim().length < 2) {
        throw new Error('Select your bank to authorize Net Banking.');
      }
    }

    const paymentId = `pay_${crypto.randomBytes(7).toString('hex')}`;
    const signature = signOrderPayload(order.order_id, paymentId);

    return {
      orderId: order.order_id,
      paymentId,
      signature,
    };
  },

  verifyAndFinalize(input: {
    userId: number;
    orderId: string;
    paymentId: string;
    signature: string;
    method: string;
  }) {
    const order = db
      .prepare('SELECT * FROM payment_orders WHERE order_id = ?')
      .get(input.orderId) as
      | {
          id: number;
          order_id: string;
          user_id: number;
          show_id: number;
          seats_json: string;
          session_id: string;
          amount: number;
          provider: string;
          status: string;
        }
      | undefined;

    if (!order || order.user_id !== input.userId) {
      throw new Error('Payment order not found or unauthorized.');
    }
    if (order.status === 'paid') {
      throw new Error('This payment order has already been completed.');
    }

    const expectedSignature = signOrderPayload(order.order_id, input.paymentId);
    if (!safeHexEqual(expectedSignature, input.signature.trim())) {
      db.prepare("UPDATE payment_orders SET status = 'failed' WHERE id = ?").run(order.id);
      throw new Error('Payment signature verification failed.');
    }

    const seats = JSON.parse(order.seats_json) as string[];
    const booking = BookingModel.createAtomic({
      userId: order.user_id,
      showId: order.show_id,
      seats,
      sessionId: order.session_id,
      paymentMethod: input.method,
      externalTxRef: input.paymentId,
    });

    db.prepare(
      "UPDATE payment_orders SET status = 'paid', gateway_payment_id = ? WHERE id = ?"
    ).run(input.paymentId, order.id);

    return booking;
  },

  listUserTransactions(userId: number) {
    return db
      .prepare(`
        SELECT
          p.*,
          b.booking_code,
          b.booking_status,
          m.title as movie_title
        FROM payments p
        JOIN bookings b ON b.id = p.booking_id
        JOIN shows s ON s.id = b.show_id
        JOIN movies m ON m.id = s.movie_id
        WHERE b.user_id = ?
        ORDER BY p.paid_at DESC
      `)
      .all(userId);
  },
};
