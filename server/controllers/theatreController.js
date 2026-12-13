const mongoose = require('mongoose');
const Theatre = require('../models/theatreModel');
const Show = require('../models/showModel');

exports.listTheatres = async (_req, res, next) => {
  try {
    const theatres = await Theatre.find().sort({ created_at: 1 }).lean();
    return res.json({
      theatres: theatres.map((t) => ({ ...t, id: String(t._id) })),
    });
  } catch (err) {
    return next(err);
  }
};

exports.createTheatre = async (req, res, next) => {
  try {
    const { name, location, city, screens_count, amenities } = req.body || {};
    if (typeof name !== 'string' || !name.trim() || typeof location !== 'string' || !location.trim()) {
      return res.status(400).json({ error: 'Theater name and location are required.' });
    }
    const theatre = await Theatre.create({
      name: name.trim(),
      location: location.trim(),
      city: typeof city === 'string' && city.trim() ? city.trim() : 'Ujjain',
      screens_count: Math.max(1, Number(screens_count) || 4),
      amenities: typeof amenities === 'string' && amenities.trim() ? amenities.trim() : 'Dolby Atmos, Recliner Seating',
    });
    return res.status(201).json({ theatre: { ...theatre.toObject(), id: String(theatre._id) } });
  } catch (err) {
    return next(err);
  }
};

exports.deleteTheatre = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid theatre ID.' });
    }
    await Show.deleteMany({ theatre_id: req.params.id });
    await Theatre.findByIdAndDelete(req.params.id);
    return res.json({ deleted: true });
  } catch (err) {
    return next(err);
  }
};
