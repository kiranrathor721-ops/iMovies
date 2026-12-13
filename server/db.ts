import Database from 'better-sqlite3';
import path from 'path';

const dbPath = path.resolve(process.cwd(), 'imovies.db');
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS movies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      synopsis TEXT NOT NULL,
      genre TEXT NOT NULL,
      language TEXT NOT NULL,
      duration_mins INTEGER NOT NULL,
      cast_list TEXT NOT NULL,
      director TEXT NOT NULL,
      release_date TEXT NOT NULL,
      rating REAL NOT NULL DEFAULT 8.0,
      poster_url TEXT NOT NULL,
      backdrop_url TEXT DEFAULT '',
      format_tags TEXT NOT NULL DEFAULT 'Standard',
      is_featured INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS theatres (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      location TEXT NOT NULL,
      city TEXT NOT NULL,
      screens_count INTEGER NOT NULL DEFAULT 4,
      amenities TEXT NOT NULL DEFAULT 'Dolby Atmos, Recliner Seating',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS shows (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      movie_id INTEGER NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
      theatre_id INTEGER NOT NULL REFERENCES theatres(id) ON DELETE CASCADE,
      screen_name TEXT NOT NULL,
      show_date TEXT NOT NULL,
      show_time TEXT NOT NULL,
      price REAL NOT NULL,
      vip_price REAL NOT NULL,
      rows_count INTEGER NOT NULL DEFAULT 8,
      cols_count INTEGER NOT NULL DEFAULT 10,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_code TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      show_id INTEGER NOT NULL REFERENCES shows(id) ON DELETE CASCADE,
      seats_json TEXT NOT NULL,
      total_amount REAL NOT NULL,
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'paid' CHECK (payment_status IN ('paid', 'refunded', 'pending')),
      booking_status TEXT NOT NULL DEFAULT 'confirmed' CHECK (booking_status IN ('confirmed', 'cancelled', 'rescheduled')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      transaction_ref TEXT NOT NULL UNIQUE,
      amount REAL NOT NULL,
      method TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'completed',
      paid_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payment_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      show_id INTEGER NOT NULL REFERENCES shows(id) ON DELETE CASCADE,
      seats_json TEXT NOT NULL,
      session_id TEXT NOT NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      provider TEXT NOT NULL DEFAULT 'sandbox',
      status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'paid', 'failed', 'expired')),
      gateway_payment_id TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS seat_locks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      show_id INTEGER NOT NULL REFERENCES shows(id) ON DELETE CASCADE,
      seat_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      user_id INTEGER,
      expires_at INTEGER NOT NULL,
      UNIQUE(show_id, seat_id)
    );

    CREATE TABLE IF NOT EXISTS favorites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      movie_id INTEGER NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, movie_id)
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      movie_id INTEGER NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      comment TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'hidden')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  seedInitialCatalog();
  migrateLocationsToUjjain();
}

function migrateLocationsToUjjain() {
  const legacy = db
    .prepare("SELECT id FROM theatres WHERE city IN ('San Francisco', 'Oakland') ORDER BY id ASC")
    .all() as { id: number }[];

  if (legacy.length === 0) return;

  const ujjainVenues = [
    {
      name: 'Cosmos Multiplex Cinema',
      location: 'Cosmos Mall, Nanakheda',
      city: 'Ujjain',
      screens_count: 5,
      amenities: 'Dolby Atmos, 4K Laser, Recliner Seating',
    },
    {
      name: 'Treasure Bazaar Cinemas',
      location: 'Dewas Road, Freeganj',
      city: 'Ujjain',
      screens_count: 4,
      amenities: 'Dolby Digital, Premium Lounge, Food Court',
    },
    {
      name: 'Rajshree Picture Palace',
      location: 'Tower Chowk, Freeganj',
      city: 'Ujjain',
      screens_count: 3,
      amenities: 'Heritage Screen, 2K Digital, Easy Parking',
    },
  ];

  const updateTheatre = db.prepare(
    'UPDATE theatres SET name = ?, location = ?, city = ?, screens_count = ?, amenities = ? WHERE id = ?'
  );

  legacy.forEach((row, idx) => {
    const v = ujjainVenues[idx % ujjainVenues.length];
    updateTheatre.run(v.name, v.location, v.city, v.screens_count, v.amenities, row.id);
  });

  // Convert legacy USD show prices (< 100) to INR pricing
  db.prepare('UPDATE shows SET price = ROUND(price * 12), vip_price = ROUND(vip_price * 14) WHERE price < 100').run();
}

function formatDateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

function seedInitialCatalog() {
  const movieCount = (db.prepare('SELECT COUNT(*) as cnt FROM movies').get() as { cnt: number }).cnt;
  if (movieCount > 0) return;

  const insertMovie = db.prepare(`
    INSERT INTO movies (title, synopsis, genre, language, duration_mins, cast_list, director, release_date, rating, poster_url, backdrop_url, format_tags, is_featured)
    VALUES (@title, @synopsis, @genre, @language, @duration_mins, @cast_list, @director, @release_date, @rating, @poster_url, @backdrop_url, @format_tags, @is_featured)
  `);

  const moviesData = [
    {
      title: 'Obsidian Horizon',
      synopsis: 'At a remote twin-moon observatory on the edge of a desert plateau, a chief astrometrician intercepts an impossible signal echoing from a dormant orbital station—forcing a quiet race against time before the next eclipse window closes.',
      genre: 'Sci-Fi',
      language: 'Hindi',
      duration_mins: 148,
      cast_list: 'Vikramaditya Sen, Meera Kulkarni, Kabir Malhotra',
      director: 'Rohan Deshmukh',
      release_date: '2026-11-18',
      rating: 9.1,
      poster_url: '/src/assets/images/poster_solaris_drift_1796446723457.jpg',
      backdrop_url: '/src/assets/images/hero_cinema_premiere_1796446721741.jpg',
      format_tags: '4K Laser · Dolby Atmos',
      is_featured: 1,
    },
    {
      title: 'Solaris Drift',
      synopsis: 'Assigned to decommission the final deep-water tether ring above Kepler-186f, salvage pilot Mara Lin discovers an uncharted atmospheric bloom pulsing in harmonic intervals beneath the basalt shelf.',
      genre: 'Sci-Fi',
      language: 'English',
      duration_mins: 136,
      cast_list: 'Naomi Cho, Lukas Lindqvist, Mateo Cruz',
      director: 'Soren Halvorsen',
      release_date: '2026-11-24',
      rating: 8.8,
      poster_url: '/src/assets/images/poster_solaris_drift_1796446723457.jpg',
      backdrop_url: '/src/assets/images/hero_cinema_premiere_1796446721741.jpg',
      format_tags: 'IMAX · Laser Projection',
      is_featured: 0,
    },
    {
      title: 'Midnight Sonata',
      synopsis: 'Over one rain-drenched night, a session jazz pianist carrying a misdirected velvet case crosses paths with an archivist searching for a lost 1958 studio master tape.',
      genre: 'Noir Drama',
      language: 'Hindi',
      duration_mins: 118,
      cast_list: 'Aarav Chatterjee, Tara Nair, Devendra Joshi',
      director: 'Ananya Verma',
      release_date: '2026-11-10',
      rating: 8.7,
      poster_url: '/src/assets/images/poster_midnight_sonata_1796446723884.jpg',
      backdrop_url: '',
      format_tags: 'Dolby Digital · Hindi / Subtitled',
      is_featured: 0,
    },
    {
      title: 'The Glass Harbor',
      synopsis: 'When monsoon gales isolate a coastal lighthouse station, a veteran keeper and his estranged marine cartographer sister must guide a stranded wooden trawler through unmarked reefs.',
      genre: 'Drama',
      language: 'English',
      duration_mins: 124,
      cast_list: 'Saoirse Brennan, Ronan Gallagher, Maeve Kerr',
      director: 'Callum MacLeod',
      release_date: '2026-11-29',
      rating: 8.5,
      poster_url: '/src/assets/images/poster_glass_harbor_1796446723570.jpg',
      backdrop_url: '',
      format_tags: 'Dolby Digital · 2D',
      is_featured: 0,
    },
    {
      title: 'The Velvet Alibi',
      synopsis: 'Aboard the winter night express winding across mountain viaducts, an investigator realizes every passenger in coach four holds an identical numbered baggage stub.',
      genre: 'Mystery',
      language: 'Hindi',
      duration_mins: 131,
      cast_list: 'Rajat Kapoor, Konkona Roy, Harshvardhan Tiwari',
      director: 'Siddharth Bhardwaj',
      release_date: '2026-12-01',
      rating: 8.6,
      poster_url: '/src/assets/images/poster_velvet_alibi_1796446724826.jpg',
      backdrop_url: '',
      format_tags: 'Dolby Atmos · Reserved',
      is_featured: 0,
    },
    {
      title: 'Crimson Bamboo',
      synopsis: 'In late autumn along mist-shrouded cedar trails, a retired swordsmith agrees to escort a courier carrying an imperial pardon before the mountain passes freeze.',
      genre: 'Action',
      language: 'Japanese',
      duration_mins: 142,
      cast_list: 'Kenji Takahashi, Haruka Sato, Daichi Morimoto',
      director: 'Takashi Kurosaki',
      release_date: '2026-11-15',
      rating: 9.0,
      poster_url: '/src/assets/images/poster_crimson_bamboo_1796446724669.jpg',
      backdrop_url: '',
      format_tags: '4K Laser · Subtitled',
      is_featured: 0,
    },
  ];

  const movieIds: number[] = [];
  for (const m of moviesData) {
    const info = insertMovie.run(m);
    movieIds.push(Number(info.lastInsertRowid));
  }

  const insertTheatre = db.prepare(`
    INSERT INTO theatres (name, location, city, screens_count, amenities)
    VALUES (@name, @location, @city, @screens_count, @amenities)
  `);

  const theatresData = [
    {
      name: 'Cosmos Multiplex Cinema',
      location: 'Cosmos Mall, Nanakheda',
      city: 'Ujjain',
      screens_count: 5,
      amenities: 'Dolby Atmos, 4K Laser, Recliner Seating',
    },
    {
      name: 'Treasure Bazaar Cinemas',
      location: 'Dewas Road, Freeganj',
      city: 'Ujjain',
      screens_count: 4,
      amenities: 'Dolby Digital, Premium Lounge, Food Court',
    },
    {
      name: 'Rajshree Picture Palace',
      location: 'Tower Chowk, Freeganj',
      city: 'Ujjain',
      screens_count: 3,
      amenities: 'Heritage Screen, 2K Digital, Easy Parking',
    },
  ];

  const theatreIds: number[] = [];
  for (const t of theatresData) {
    const info = insertTheatre.run(t);
    theatreIds.push(Number(info.lastInsertRowid));
  }

  const insertShow = db.prepare(`
    INSERT INTO shows (movie_id, theatre_id, screen_name, show_date, show_time, price, vip_price, rows_count, cols_count)
    VALUES (@movie_id, @theatre_id, @screen_name, @show_date, @show_time, @price, @vip_price, @rows_count, @cols_count)
  `);

  const today = formatDateOffset(0);
  const tomorrow = formatDateOffset(1);
  const dayAfter = formatDateOffset(2);

  const times = ['12:30', '15:45', '18:30', '21:15'];
  const screens = ['Audi 1 · Atmos', 'Audi 2 · 4K Laser', 'Audi 3 · Gold', 'Audi 4 · Classic'];

  movieIds.forEach((movieId, mIdx) => {
    [today, tomorrow, dayAfter].forEach((date, dIdx) => {
      const theatreA = theatreIds[mIdx % theatreIds.length];
      const theatreB = theatreIds[(mIdx + 1) % theatreIds.length];

      insertShow.run({
        movie_id: movieId,
        theatre_id: theatreA,
        screen_name: screens[mIdx % screens.length],
        show_date: date,
        show_time: times[(mIdx + dIdx) % times.length],
        price: 190,
        vip_price: 320,
        rows_count: 8,
        cols_count: 10,
      });

      insertShow.run({
        movie_id: movieId,
        theatre_id: theatreA,
        screen_name: screens[(mIdx + 1) % screens.length],
        show_date: date,
        show_time: times[(mIdx + dIdx + 2) % times.length],
        price: 220,
        vip_price: 360,
        rows_count: 8,
        cols_count: 10,
      });

      insertShow.run({
        movie_id: movieId,
        theatre_id: theatreB,
        screen_name: screens[(mIdx + 2) % screens.length],
        show_date: date,
        show_time: times[(mIdx + 1) % times.length],
        price: 170,
        vip_price: 290,
        rows_count: 8,
        cols_count: 10,
      });
    });
  });
}
