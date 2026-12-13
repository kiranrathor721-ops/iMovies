import { Router } from 'express';
import { type AuthenticatedRequest, fetchUser, requireAdmin, signAuthToken } from '../middlewares/fetchUser.ts';
import { AdminModel } from '../models/adminModel.ts';
import { BookingModel } from '../models/bookingModel.ts';
import { ReviewModel } from '../models/reviewModel.ts';
import { UserModel } from '../models/userModel.ts';

export const adminRoutes = Router();

adminRoutes.get('/status', (_req, res) => {
  return res.json(AdminModel.getBootstrapStatus());
});

adminRoutes.post('/bootstrap', (req, res) => {
  const { name, email, password } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ error: 'Admin name must be at least 2 characters.' });
  }
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ error: 'Valid email address is required.' });
  }
  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ error: 'Admin password must be at least 8 characters.' });
  }

  try {
    const admin = AdminModel.claimInitialAdmin({ name, email, password });
    const token = signAuthToken({
      id: admin.id,
      name: admin.name,
      email: admin.email,
      role: 'admin',
    });
    return res.status(201).json({ token, user: admin });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to initialize admin.';
    return res.status(409).json({ error: message });
  }
});

adminRoutes.post('/login', (req, res) => {
  const { email, password, passcode } = req.body ?? {};

  if (typeof passcode === 'string' && passcode.trim().length > 0) {
    if (!AdminModel.verifyEnvPasscode(passcode)) {
      return res.status(401).json({ error: 'Invalid admin passcode.' });
    }
    const admin = AdminModel.ensureEnvPasscodeAdmin();
    const token = signAuthToken(admin);
    return res.json({ token, user: admin });
  }

  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Admin email and password are required.' });
  }

  const user = UserModel.findByEmail(email);
  if (!user || user.role !== 'admin' || !UserModel.verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid administrator credentials.' });
  }

  const token = signAuthToken({
    id: user.id,
    name: user.name,
    email: user.email,
    role: 'admin',
  });

  return res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
    },
  });
});

adminRoutes.get('/overview', fetchUser, requireAdmin, (_req: AuthenticatedRequest, res) => {
  return res.json(AdminModel.getOverviewMetrics());
});

adminRoutes.get('/users', fetchUser, requireAdmin, (_req: AuthenticatedRequest, res) => {
  return res.json({ users: AdminModel.listUsers() });
});

adminRoutes.get('/bookings', fetchUser, requireAdmin, (_req: AuthenticatedRequest, res) => {
  return res.json({ bookings: BookingModel.listAll() });
});

adminRoutes.patch('/bookings/:id/cancel', fetchUser, requireAdmin, (req: AuthenticatedRequest, res) => {
  const bookingId = Number(req.params.id);
  if (!Number.isInteger(bookingId) || bookingId <= 0) {
    return res.status(400).json({ error: 'Invalid booking ID.' });
  }
  try {
    const booking = BookingModel.cancel(bookingId, req.user!.id, true);
    return res.json({ booking });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to cancel booking.';
    return res.status(400).json({ error: message });
  }
});

adminRoutes.get('/reviews', fetchUser, requireAdmin, (_req: AuthenticatedRequest, res) => {
  return res.json({ reviews: ReviewModel.listAll() });
});

adminRoutes.patch('/reviews/:id', fetchUser, requireAdmin, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { status } = req.body ?? {};
  if (!Number.isInteger(id) || id <= 0 || (status !== 'approved' && status !== 'hidden')) {
    return res.status(400).json({ error: 'Invalid review update payload.' });
  }
  const review = ReviewModel.setStatus(id, status);
  return res.json({ review });
});

adminRoutes.delete('/reviews/:id', fetchUser, requireAdmin, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid review ID.' });
  }
  ReviewModel.remove(id);
  return res.json({ deleted: true });
});
