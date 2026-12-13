const mongoose = require('mongoose');
const Movie = require('../models/movieModel');
const Theatre = require('../models/theatreModel');
const Show = require('../models/showModel');

async function connectDB() {
  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/Imovies';
  await mongoose.connect(mongoUri);
  console.log('Connected to MongoDB');
  await seedInitialData();
}

function formatDateOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

async function seedInitialData() {
  const count = await Movie.countDocuments();
  if (count > 0) return;

  const movies = await Movie.insertMany([
    {
      title: 'Obsidian Horizon',
      synopsis:
        'At a remote twin-moon observatory on the edge of a desert plateau, a chief astrometrician intercepts an impossible signal echoing from a dormant orbital station—forcing a quiet race against time before the next eclipse window closes.',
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
      is_featured: true,
    },
    {
      title: 'Solaris Drift',
      synopsis:
        'Assigned to decommission the final deep-water tether ring above Kepler-186f, salvage pilot Mara Lin discovers an uncharted atmospheric bloom pulsing in harmonic intervals beneath the basalt shelf.',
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
      is_featured: false,
    },
    {
      title: 'Midnight Sonata',
      synopsis:
        'Over one rain-drenched night, a session jazz pianist carrying a misdirected velvet case crosses paths with an archivist searching for a lost 1958 studio master tape.',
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
      is_featured: false,
    },
    {
      title: 'The Glass Harbor',
      synopsis:
        'When monsoon gales isolate a coastal lighthouse station, a veteran keeper and his estranged marine cartographer sister must guide a stranded wooden trawler through unmarked reefs.',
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
      is_featured: false,
    },
    {
      title: 'The Velvet Alibi',
      synopsis:
        'Aboard the winter night express winding across mountain viaducts, an investigator realizes every passenger in coach four holds an identical numbered baggage stub.',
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
      is_featured: false,
    },
    {
      title: 'Crimson Bamboo',
      synopsis:
        'In late autumn along mist-shrouded cedar trails, a retired swordsmith agrees to escort a courier carrying an imperial pardon before the mountain passes freeze.',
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
      is_featured: false,
    },
  ]);

  const theatres = await Theatre.insertMany([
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
  ]);

  const dates = [formatDateOffset(0), formatDateOffset(1), formatDateOffset(2)];
  const times = ['12:30', '15:45', '18:30', '21:15'];
  const screens = ['Audi 1 · Atmos', 'Audi 2 · 4K Laser', 'Audi 3 · Gold', 'Audi 4 · Classic'];

  const showDocs = [];
  movies.forEach((movie, mIdx) => {
    dates.forEach((date, dIdx) => {
      const theatreA = theatres[mIdx % theatres.length];
      const theatreB = theatres[(mIdx + 1) % theatres.length];

      showDocs.push({
        movie_id: movie._id,
        theatre_id: theatreA._id,
        screen_name: screens[mIdx % screens.length],
        show_date: date,
        show_time: times[(mIdx + dIdx) % times.length],
        price: 190,
        vip_price: 320,
        rows_count: 8,
        cols_count: 10,
      });

      showDocs.push({
        movie_id: movie._id,
        theatre_id: theatreB._id,
        screen_name: screens[(mIdx + 1) % screens.length],
        show_date: date,
        show_time: times[(mIdx + dIdx + 2) % times.length],
        price: 220,
        vip_price: 360,
        rows_count: 8,
        cols_count: 10,
      });
    });
  });

  await Show.insertMany(showDocs);
}

module.exports = { connectDB };
