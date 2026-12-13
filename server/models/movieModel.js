const mongoose = require('mongoose');

const movieSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    synopsis: { type: String, default: 'Now showing in select theaters.' },
    genre: { type: String, default: 'Drama', trim: true },
    language: { type: String, default: 'Hindi', trim: true },
    duration_mins: { type: Number, default: 120 },
    cast_list: { type: String, default: 'Ensemble Cast' },
    director: { type: String, default: 'Staff Director', trim: true },
    release_date: { type: String, default: () => new Date().toISOString().split('T')[0] },
    rating: { type: Number, default: 8.2 },
    poster_url: { type: String, default: '' },
    backdrop_url: { type: String, default: '' },
    format_tags: { type: String, default: '4K Laser' },
    is_featured: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

module.exports = mongoose.model('Movie', movieSchema);
