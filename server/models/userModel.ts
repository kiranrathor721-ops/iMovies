import bcrypt from 'bcryptjs';
import { db } from '../db.ts';

export interface UserRecord {
  id: number;
  name: string;
  email: string;
  phone: string;
  password_hash: string;
  role: 'user' | 'admin';
  created_at: string;
}

export const UserModel = {
  findByEmail(email: string): UserRecord | undefined {
    return db
      .prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)')
      .get(email.trim()) as UserRecord | undefined;
  },

  findById(id: number): Omit<UserRecord, 'password_hash'> | undefined {
    return db
      .prepare('SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?')
      .get(id) as Omit<UserRecord, 'password_hash'> | undefined;
  },

  createUser(input: { name: string; email: string; phone?: string; password: string; role?: 'user' | 'admin' }) {
    const hash = bcrypt.hashSync(input.password, 10);
    const info = db
      .prepare('INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)')
      .run(input.name.trim(), input.email.trim().toLowerCase(), (input.phone || '').trim(), hash, input.role || 'user');
    return this.findById(Number(info.lastInsertRowid))!;
  },

  verifyPassword(plain: string, hash: string): boolean {
    return bcrypt.compareSync(plain, hash);
  },

  updateProfile(userId: number, input: { name: string; phone?: string }) {
    db.prepare('UPDATE users SET name = ?, phone = ? WHERE id = ?').run(
      input.name.trim(),
      (input.phone || '').trim(),
      userId
    );
    return this.findById(userId);
  },
};
