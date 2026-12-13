const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/userModel');

const RUNTIME_JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

function signAuthToken(payload) {
  return jwt.sign(payload, RUNTIME_JWT_SECRET, { expiresIn: '24h' });
}

function verifyAuthToken(token) {
  return jwt.verify(token, RUNTIME_JWT_SECRET);
}

async function fetchUser(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = verifyAuthToken(token);
    const dbUser = await User.findById(decoded.id).select('_id name email phone role');
    if (!dbUser) {
      return res.status(401).json({ error: 'Account no longer exists.' });
    }
    req.user = {
      id: String(dbUser._id),
      name: dbUser.name,
      email: dbUser.email,
      phone: dbUser.phone,
      role: dbUser.role,
    };
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  return next();
}

module.exports = {
  signAuthToken,
  verifyAuthToken,
  fetchUser,
  requireAdmin,
};
