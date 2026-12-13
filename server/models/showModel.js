const mongoose = require('mongoose');

const seatLockSchema = new mongoose.Schema(
  {
    seatId: { type: String, required: true },
    sessionId: { type: String, required: true },
    expiresAt: { type: Number, required: true },
  },
  { _id: false }
);

const showSchema = new mongoose.Schema(
  {
    movie_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Movie', required: true },
    theatre_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Theatre', required: true },
    screen_name: { type: String, required: true, default: 'Audi 1' },
    show_date: { type: String, required: true },
    show_time: { type: String, required: true },
    price: { type: Number, required: true, default: 190 },
    vip_price: { type: Number, required: true, default: 320 },
    rows_count: { type: Number, default: 8, min: 5, max: 12 },
    cols_count: { type: Number, default: 10, min: 6, max: 14 },
    booked_seats: { type: [String], default: [] },
    locked_seats: { type: [seatLockSchema], default: [] },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

module.exports = mongoose.model('Show', showSchema);
