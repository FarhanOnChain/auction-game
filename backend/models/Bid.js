const mongoose = require('mongoose');

const bidSchema = new mongoose.Schema({
  room: { type: mongoose.Schema.Types.ObjectId, ref: 'AuctionRoom', required: true },
  player: { type: mongoose.Schema.Types.ObjectId, ref: 'Player', required: true },
  bidder: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', required: true },
  amount: { type: Number, required: true },
  isWinning: { type: Boolean, default: false },
  timestamp: { type: Date, default: Date.now }
});

bidSchema.index({ room: 1, player: 1, timestamp: -1 });

module.exports = mongoose.model('Bid', bidSchema);
