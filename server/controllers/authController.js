const bcrypt = require('bcryptjs');
const User = require('../models/userModel');
const { signAuthToken } = require('../middlewares/fetchUser');

exports.register = async (req, res, next) => {
  try {
    const { name, email, phone, password } = req.body || {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
    }
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const existing = await User.findOne({ email: email.trim().toLowerCase() });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const password_hash = bcrypt.hashSync(password, 10);
    const user = await User.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: typeof phone === 'string' ? phone.trim() : '',
      password_hash,
      role: 'user',
    });

    const token = signAuthToken({
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
    });

    return res.status(201).json({
      token,
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        created_at: user.created_at,
      },
    });
  } catch (err) {
    return next(err);
  }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signAuthToken({
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
    });

    return res.json({
      token,
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        created_at: user.created_at,
      },
    });
  } catch (err) {
    return next(err);
  }
};

exports.logout = (_req, res) => {
  return res.json({ ok: true, message: 'Signed out successfully.' });
};

exports.getMe = (req, res) => {
  return res.json({ user: req.user });
};

exports.updateProfile = async (req, res, next) => {
  try {
    const { name, phone } = req.body || {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Name must be at least 2 characters.' });
    }
    const updated = await User.findByIdAndUpdate(
      req.user.id,
      { name: name.trim(), phone: typeof phone === 'string' ? phone.trim() : '' },
      { new: true }
    ).select('_id name email phone role created_at');

    return res.json({
      user: {
        id: String(updated._id),
        name: updated.name,
        email: updated.email,
        phone: updated.phone,
        role: updated.role,
        created_at: updated.created_at,
      },
    });
  } catch (err) {
    return next(err);
  }
};
