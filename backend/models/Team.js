const mongoose = require('mongoose');

const teamSchema = new mongoose.Schema({
  name: { type: String, required: true },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  room: { type: mongoose.Schema.Types.ObjectId, ref: 'AuctionRoom', required: true },
  sport: { type: String, enum: ['cricket', 'football'], required: true },
  budget: { type: Number, required: true },
  budgetRemaining: { type: Number, required: true },
  color: { type: String, default: '#4a90e2' },
  logo: { type: String, default: '' },
  players: [{
    player: { type: mongoose.Schema.Types.ObjectId, ref: 'Player' },
    pricePaid: { type: Number }
  }],
  // Position requirements tracking
  positionsFilled: { type: mongoose.Schema.Types.Mixed, default: {} },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Team', teamSchema);
