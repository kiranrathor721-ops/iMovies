import { Router } from 'express';
import { type AuthenticatedRequest, fetchUser, signAuthToken } from '../middlewares/fetchUser.ts';
import { UserModel } from '../models/userModel.ts';

export const authRoutes = Router();

authRoutes.post('/register', (req, res) => {
  const { name, email, phone, password } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
  }
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const existing = UserModel.findByEmail(email);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const user = UserModel.createUser({
    name,
    email,
    phone: typeof phone === 'string' ? phone : '',
    password,
    role: 'user',
  });

  const token = signAuthToken({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  });

  return res.status(201).json({ token, user });
});

authRoutes.post('/login', (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const userRecord = UserModel.findByEmail(email);
  if (!userRecord || !UserModel.verifyPassword(password, userRecord.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const token = signAuthToken({
    id: userRecord.id,
    name: userRecord.name,
    email: userRecord.email,
    role: userRecord.role,
  });

  return res.json({
    token,
    user: {
      id: userRecord.id,
      name: userRecord.name,
      email: userRecord.email,
      phone: userRecord.phone,
      role: userRecord.role,
      created_at: userRecord.created_at,
    },
  });
});

authRoutes.get('/me', fetchUser, (req: AuthenticatedRequest, res) => {
  const user = UserModel.findById(req.user!.id);
  if (!user) {
    return res.status(404).json({ error: 'User not found.' });
  }
  return res.json({ user });
});

authRoutes.put('/profile', fetchUser, (req: AuthenticatedRequest, res) => {
  const { name, phone } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ error: 'Name must be at least 2 characters.' });
  }

  const updated = UserModel.updateProfile(req.user!.id, {
    name,
    phone: typeof phone === 'string' ? phone : '',
  });
  return res.json({ user: updated });
});
