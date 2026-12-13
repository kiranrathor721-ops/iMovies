const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema(
  {
    booking_code: { type: String, required: true, unique: true },
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    show_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Show', required: true },
    seats: { type: [String], required: true },
    total_amount: { type: Number, required: true },
    payment_method: { type: String, required: true },
    transaction_ref: { type: String, required: true },
    payment_status: { type: String, enum: ['paid', 'refunded', 'pending'], default: 'paid' },
    booking_status: { type: String, enum: ['confirmed', 'cancelled', 'rescheduled'], default: 'confirmed' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

module.exports = mongoose.model('Booking', bookingSchema);
