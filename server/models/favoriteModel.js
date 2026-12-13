const mongoose = require('mongoose');

const favoriteSchema = new mongoose.Schema(
  {
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    movie_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Movie', required: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

favoriteSchema.index({ user_id: 1, movie_id: 1 }, { unique: true });

module.exports = mongoose.model('Favorite', favoriteSchema);
