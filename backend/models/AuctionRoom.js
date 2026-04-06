const mongoose = require('mongoose');

const auctionRoomSchema = new mongoose.Schema({
  name: { type: String, required: true },
  code: { type: String, required: true, unique: true }, // 6-char join code
  sport: { type: String, enum: ['cricket', 'football'], required: true },
  mode: { type: String, enum: ['auto', 'manual'], default: 'auto' },
  admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  
  status: {
    type: String,
    enum: ['waiting', 'active', 'paused', 'completed'],
    default: 'waiting'
  },
  
  settings: {
    maxTeams: { type: Number, default: 8 },
    teamBudget: { type: Number }, // overrides default if set
    bidTimer: { type: Number, default: 30 }, // seconds per bid
    minBidIncrement: { type: Number, default: 100000 }, // 100k
    teamSize: { type: Number } // overrides default
  },

  players: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Player' }],
  currentPlayerIndex: { type: Number, default: 0 },
  currentPlayer: { type: mongoose.Schema.Types.ObjectId, ref: 'Player', default: null },
  
  auctionOrder: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Player' }], // shuffled order
  
  teams: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Team' }],
  participants: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team' },
    joinedAt: { type: Date, default: Date.now }
  }],

  currentBid: {
    amount: { type: Number, default: 0 },
    bidder: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
    timerEnd: { type: Date, default: null }
  },

  completedAt: { type: Date },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('AuctionRoom', auctionRoomSchema);
