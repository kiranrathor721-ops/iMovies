import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { db } from '../db.ts';

// Runtime-generated fallback ensures zero hardcoded secrets in source code
const RUNTIME_JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

export interface AuthPayload {
  id: number;
  email: string;
  name: string;
  role: 'user' | 'admin';
}

export interface AuthenticatedRequest extends Request {
  user?: AuthPayload;
}

export function signAuthToken(payload: AuthPayload): string {
  return jwt.sign(payload, RUNTIME_JWT_SECRET, { expiresIn: '24h' });
}

export function verifyAuthToken(token: string): AuthPayload {
  return jwt.verify(token, RUNTIME_JWT_SECRET) as AuthPayload;
}

export function fetchUser(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = verifyAuthToken(token);
    const dbUser = db
      .prepare('SELECT id, name, email, role FROM users WHERE id = ?')
      .get(decoded.id) as AuthPayload | undefined;

    if (!dbUser) {
      return res.status(401).json({ error: 'Account no longer exists.' });
    }

    req.user = dbUser;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}

export function optionalUser(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    try {
      const decoded = verifyAuthToken(token);
      const dbUser = db
        .prepare('SELECT id, name, email, role FROM users WHERE id = ?')
        .get(decoded.id) as AuthPayload | undefined;
      if (dbUser) {
        req.user = dbUser;
      }
    } catch {
      // Ignore invalid optional token
    }
  }
  return next();
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  return next();
}
