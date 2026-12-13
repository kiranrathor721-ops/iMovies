import { Router } from 'express';
import { type AuthenticatedRequest, fetchUser } from '../middlewares/fetchUser.ts';
import { BookingModel } from '../models/bookingModel.ts';

export const bookingRoutes = Router();

bookingRoutes.get('/mine', fetchUser, (req: AuthenticatedRequest, res) => {
  const bookings = BookingModel.listByUser(req.user!.id);
  return res.json({ bookings });
});

bookingRoutes.post('/', fetchUser, (req: AuthenticatedRequest, res) => {
  const { showId, seats, sessionId, paymentMethod } = req.body ?? {};
  const parsedShowId = Number(showId);
  if (!Number.isInteger(parsedShowId) || parsedShowId <= 0) {
    return res.status(400).json({ error: 'Invalid showtime ID.' });
  }
  if (!Array.isArray(seats) || seats.length === 0) {
    return res.status(400).json({ error: 'Please select at least one seat.' });
  }
  const allowedMethods = ['UPI (GPay / PhonePe)', 'Credit / Debit Card', 'Net Banking'];
  const method = typeof paymentMethod === 'string' && allowedMethods.includes(paymentMethod)
    ? paymentMethod
    : 'UPI (GPay / PhonePe)';

  try {
    const booking = BookingModel.createAtomic({
      userId: req.user!.id,
      showId: parsedShowId,
      seats: seats.map(String),
      sessionId: typeof sessionId === 'string' ? sessionId : `user-${req.user!.id}`,
      paymentMethod: method,
    });
    return res.status(201).json({ booking });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to complete booking.';
    return res.status(409).json({ error: message });
  }
});

bookingRoutes.patch('/:id/cancel', fetchUser, (req: AuthenticatedRequest, res) => {
  const bookingId = Number(req.params.id);
  if (!Number.isInteger(bookingId) || bookingId <= 0) {
    return res.status(400).json({ error: 'Invalid booking ID.' });
  }
  try {
    const booking = BookingModel.cancel(bookingId, req.user!.id, req.user!.role === 'admin');
    return res.json({ booking });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to cancel booking.';
    return res.status(400).json({ error: message });
  }
});

bookingRoutes.patch('/:id/reschedule', fetchUser, (req: AuthenticatedRequest, res) => {
  const bookingId = Number(req.params.id);
  const newShowId = Number(req.body?.newShowId);
  if (!Number.isInteger(bookingId) || bookingId <= 0 || !Number.isInteger(newShowId) || newShowId <= 0) {
    return res.status(400).json({ error: 'Valid booking and showtime IDs are required.' });
  }
  try {
    const booking = BookingModel.reschedule(bookingId, req.user!.id, newShowId);
    return res.json({ booking });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to reschedule booking.';
    return res.status(400).json({ error: message });
  }
});
