import { Router } from 'express';
import { type AuthenticatedRequest, fetchUser } from '../middlewares/fetchUser.ts';
import { PaymentModel, isLiveRazorpayConfigured } from '../models/paymentModel.ts';

export const paymentRoutes = Router();

const ALLOWED_METHODS = ['UPI (GPay / PhonePe)', 'Credit / Debit Card', 'Net Banking'];

paymentRoutes.get('/config', (_req, res) => {
  return res.json({
    mode: isLiveRazorpayConfigured() ? 'razorpay' : 'sandbox',
    currency: 'INR',
    convenienceFeePerSeat: 25,
    methods: ALLOWED_METHODS,
  });
});

paymentRoutes.post('/create-order', fetchUser, async (req: AuthenticatedRequest, res) => {
  const { showId, seats, sessionId } = req.body ?? {};
  const parsedShowId = Number(showId);
  if (!Number.isInteger(parsedShowId) || parsedShowId <= 0) {
    return res.status(400).json({ error: 'Invalid showtime ID.' });
  }
  if (!Array.isArray(seats) || seats.length === 0) {
    return res.status(400).json({ error: 'Please select at least one seat.' });
  }

  try {
    const order = await PaymentModel.createOrder({
      userId: req.user!.id,
      showId: parsedShowId,
      seats: seats.map(String),
      sessionId: typeof sessionId === 'string' ? sessionId : `user-${req.user!.id}`,
    });
    return res.status(201).json({ order });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to create payment order.';
    return res.status(409).json({ error: message });
  }
});

paymentRoutes.post('/authorize-sandbox', fetchUser, (req: AuthenticatedRequest, res) => {
  const { orderId, method, details } = req.body ?? {};
  if (typeof orderId !== 'string' || !orderId.trim()) {
    return res.status(400).json({ error: 'Order ID is required.' });
  }
  const cleanMethod =
    typeof method === 'string' && ALLOWED_METHODS.includes(method) ? method : ALLOWED_METHODS[0];

  try {
    const auth = PaymentModel.authorizeSandboxPayment({
      userId: req.user!.id,
      orderId: orderId.trim(),
      method: cleanMethod,
      details: typeof details === 'object' && details !== null ? details : {},
    });
    return res.json(auth);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Payment authorization declined.';
    return res.status(400).json({ error: message });
  }
});

paymentRoutes.post('/verify', fetchUser, (req: AuthenticatedRequest, res) => {
  const { orderId, paymentId, signature, method } = req.body ?? {};
  if (
    typeof orderId !== 'string' ||
    typeof paymentId !== 'string' ||
    typeof signature !== 'string'
  ) {
    return res.status(400).json({ error: 'Order ID, payment ID, and signature are required.' });
  }
  const cleanMethod =
    typeof method === 'string' && ALLOWED_METHODS.includes(method) ? method : ALLOWED_METHODS[0];

  try {
    const booking = PaymentModel.verifyAndFinalize({
      userId: req.user!.id,
      orderId: orderId.trim(),
      paymentId: paymentId.trim(),
      signature: signature.trim(),
      method: cleanMethod,
    });
    return res.status(201).json({ booking });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Payment verification failed.';
    return res.status(400).json({ error: message });
  }
});

paymentRoutes.get('/history', fetchUser, (req: AuthenticatedRequest, res) => {
  return res.json({ transactions: PaymentModel.listUserTransactions(req.user!.id) });
});
