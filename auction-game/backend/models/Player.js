const mongoose = require('mongoose');

const playerSchema = new mongoose.Schema({
  name: { type: String, required: true },
  sport: { type: String, enum: ['cricket', 'football'], required: true },
  position: { type: String, required: true },
  // Cricket positions: Batsman, WK, All-rounder, Pacer, Spinner
  // Football positions: GK, Defender, Midfielder, Forward
  team: { type: String }, // real-world team
  nationality: { type: String },
  age: { type: Number },
  rating: { type: Number, default: 70 }, // 0-100
  basePrice: { type: Number, required: true },
  stats: { type: mongoose.Schema.Types.Mixed, default: {} },
  imageUrl: { type: String, default: '' },
  externalId: { type: String }, // ID from external API
  source: { type: String, enum: ['api', 'manual'], default: 'api' },
  isActive: { type: Boolean, default: true },
  soldTo: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
  soldPrice: { type: Number, default: null },
  createdAt: { type: Date, default: Date.now }
});

playerSchema.index({ sport: 1, position: 1 });
playerSchema.index({ externalId: 1, sport: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('Player', playerSchema);
