const mongoose = require('mongoose');

const theatreSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    location: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true, default: 'Ujjain' },
    screens_count: { type: Number, default: 4, min: 1 },
    amenities: { type: String, default: 'Dolby Atmos, Recliner Seating' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

module.exports = mongoose.model('Theatre', theatreSchema);
