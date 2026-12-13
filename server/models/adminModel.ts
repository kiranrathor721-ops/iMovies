import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { db } from '../db.ts';

function safeCompareSecret(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export const AdminModel = {
  getBootstrapStatus() {
    const adminCount = (db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'").get() as { cnt: number }).cnt;
    const envPasscodeSet = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    return {
      needsBootstrap: adminCount === 0 && !envPasscodeSet,
      hasAdminAccount: adminCount > 0,
      envPasscodeConfigured: envPasscodeSet,
    };
  },

  claimInitialAdmin(input: { name: string; email: string; password: string }) {
    const tx = db.transaction(() => {
      const status = this.getBootstrapStatus();
      if (!status.needsBootstrap) {
        throw new Error('Admin setup has already been claimed or configured.');
      }

      const existing = db
        .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)')
        .get(input.email.trim()) as { id: number } | undefined;
      if (existing) {
        throw new Error('An account with that email already exists.');
      }

      const hash = bcrypt.hashSync(input.password, 10);
      const info = db
        .prepare("INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, '', ?, 'admin')")
        .run(input.name.trim(), input.email.trim().toLowerCase(), hash);

      return db
        .prepare('SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?')
        .get(Number(info.lastInsertRowid)) as {
          id: number;
          name: string;
          email: string;
          phone: string;
          role: 'admin';
          created_at: string;
        };
    });

    return tx();
  },

  verifyEnvPasscode(passcode: string): boolean {
    const configured = process.env.ADMIN_PASSCODE?.trim();
    if (!configured) return false;
    return safeCompareSecret(passcode, configured);
  },

  ensureEnvPasscodeAdmin() {
    let admin = db
      .prepare("SELECT id, name, email, role FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1")
      .get() as { id: number; name: string; email: string; role: 'admin' } | undefined;

    if (!admin) {
      const placeholderHash = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10);
      const info = db
        .prepare("INSERT INTO users (name, email, phone, password_hash, role) VALUES ('Cinema Administrator', 'admin@imovies.local', '', ?, 'admin')")
        .run(placeholderHash);
      admin = {
        id: Number(info.lastInsertRowid),
        name: 'Cinema Administrator',
        email: 'admin@imovies.local',
        role: 'admin',
      };
    }
    return admin;
  },

  getOverviewMetrics() {
    const totals = db
      .prepare(`
        SELECT
          (SELECT COUNT(*) FROM movies) as movieCount,
          (SELECT COUNT(*) FROM theatres) as theatreCount,
          (SELECT COUNT(*) FROM shows) as showCount,
          (SELECT COUNT(*) FROM users WHERE role = 'user') as customerCount,
          (SELECT COUNT(*) FROM bookings WHERE booking_status != 'cancelled') as activeBookings,
          (SELECT COALESCE(SUM(total_amount), 0) FROM bookings WHERE payment_status = 'paid' AND booking_status != 'cancelled') as grossRevenue,
          (SELECT COUNT(*) FROM reviews) as reviewCount
      `)
      .get() as Record<string, number>;

    const revenueByMovie = db
      .prepare(`
        SELECT
          m.id,
          m.title,
          COUNT(b.id) as bookingsCount,
          COALESCE(SUM(CASE WHEN b.booking_status != 'cancelled' THEN b.total_amount ELSE 0 END), 0) as revenue
        FROM movies m
        LEFT JOIN shows s ON s.movie_id = m.id
        LEFT JOIN bookings b ON b.show_id = s.id
        GROUP BY m.id
        ORDER BY revenue DESC, m.id ASC
      `)
      .all();

    return { totals, revenueByMovie };
  },

  listUsers() {
    return db
      .prepare(`
        SELECT
          u.id,
          u.name,
          u.email,
          u.phone,
          u.role,
          u.created_at,
          (SELECT COUNT(*) FROM bookings b WHERE b.user_id = u.id) as bookings_count
        FROM users u
        ORDER BY u.created_at DESC
      `)
      .all();
  },
};
