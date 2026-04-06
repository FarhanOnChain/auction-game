const AuctionRoom = require('../models/AuctionRoom');
const Team = require('../models/Team');
const Player = require('../models/Player');
const Bid = require('../models/Bid');
const { CRICKET_RULES, FOOTBALL_RULES } = require('./playerService');

// In-memory timers per room
const roomTimers = new Map();
const roomCallbacks = new Map(); // roomId -> onBidEnd callback

function getRules(sport) {
  return sport === 'cricket' ? CRICKET_RULES : FOOTBALL_RULES;
}

function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

async function startAuction(roomId, onBidEnd) {
  const room = await AuctionRoom.findById(roomId).populate('players');
  if (!room) throw new Error('Room not found');

  // Shuffle players for random auction order
  const shuffled = shuffleArray(room.players.map(p => p._id));
  room.auctionOrder = shuffled;
  room.currentPlayerIndex = 0;
  room.status = 'active';
  await room.save();

  roomCallbacks.set(roomId.toString(), onBidEnd);
  await advanceToNextPlayer(roomId);
  return room;
}

async function advanceToNextPlayer(roomId) {
  const room = await AuctionRoom.findById(roomId).populate('auctionOrder');
  if (!room) return;

  // Find next unsold player
  let idx = room.currentPlayerIndex;
  while (idx < room.auctionOrder.length) {
    const playerId = room.auctionOrder[idx];
    const player = await Player.findById(playerId);
    if (player && !player.soldTo) break;
    idx++;
  }

  if (idx >= room.auctionOrder.length) {
    // Auction complete
    room.status = 'completed';
    room.completedAt = new Date();
    await room.save();
    const cb = roomCallbacks.get(roomId.toString());
    if (cb) cb(roomId, null, null, true);
    return;
  }

  const currentPlayer = await Player.findById(room.auctionOrder[idx]);
  room.currentPlayerIndex = idx;
  room.currentPlayer = currentPlayer._id;
  room.currentBid = {
    amount: 0,
    bidder: null,
    team: null,
    timerEnd: new Date(Date.now() + (room.settings.bidTimer || 30) * 1000)
  };
  await room.save();

  // Start timer
  startBidTimer(roomId, room.settings.bidTimer || 30);

  const cb = roomCallbacks.get(roomId.toString());
  if (cb) cb(roomId, currentPlayer, null, false);
}

function startBidTimer(roomId, seconds) {
  clearTimer(roomId);
  const timer = setTimeout(async () => {
    await handleTimerExpiry(roomId.toString());
  }, seconds * 1000);
  roomTimers.set(roomId.toString(), timer);
}

function clearTimer(roomId) {
  const existing = roomTimers.get(roomId.toString());
  if (existing) {
    clearTimeout(existing);
    roomTimers.delete(roomId.toString());
  }
}

async function handleTimerExpiry(roomId) {
  const room = await AuctionRoom.findById(roomId)
    .populate('currentPlayer')
    .populate('currentBid.team');
  if (!room || room.status !== 'active') return;

  const player = room.currentPlayer;
  const winningBid = room.currentBid;

  if (winningBid && winningBid.team && winningBid.amount > 0) {
    // Sell player to highest bidder
    await finalizePlayerSale(roomId, player, winningBid);
  } else {
    // Unsold - skip player
    console.log(`[Auction] Player ${player?.name} went unsold`);
  }

  // Advance to next player
  const room2 = await AuctionRoom.findById(roomId);
  if (room2 && room2.status === 'active') {
    room2.currentPlayerIndex++;
    await room2.save();
    await advanceToNextPlayer(roomId);
  }
}

async function finalizePlayerSale(roomId, player, bid) {
  // Mark player as sold
  await Player.findByIdAndUpdate(player._id, {
    soldTo: bid.team,
    soldPrice: bid.amount
  });

  // Update team
  await Team.findByIdAndUpdate(bid.team, {
    $push: { players: { player: player._id, pricePaid: bid.amount } },
    $inc: { budgetRemaining: -bid.amount }
  });

  // Mark winning bid
  await Bid.updateMany(
    { room: roomId, player: player._id },
    { isWinning: false }
  );
  await Bid.updateOne(
    { room: roomId, player: player._id, team: bid.team, amount: bid.amount },
    { isWinning: true }
  );

  console.log(`[Auction] ${player.name} sold to team ${bid.team} for ${bid.amount}`);

  const cb = roomCallbacks.get(roomId.toString());
  if (cb) cb(roomId, player, bid, false, true); // true = sale completed
}

async function placeBid(roomId, userId, teamId, amount) {
  const room = await AuctionRoom.findById(roomId);
  if (!room) throw new Error('Room not found');
  if (room.status !== 'active') throw new Error('Auction is not active');

  const team = await Team.findById(teamId);
  if (!team) throw new Error('Team not found');
  if (team.owner.toString() !== userId.toString()) throw new Error('Not your team');

  const player = await Player.findById(room.currentPlayer);
  if (!player) throw new Error('No current player');

  const rules = getRules(room.sport);
  const minBid = room.currentBid.amount > 0
    ? room.currentBid.amount + (room.settings.minBidIncrement || 100000)
    : player.basePrice;

  if (amount < minBid) throw new Error(`Minimum bid is ${minBid}`);
  if (amount > team.budgetRemaining) throw new Error(`Insufficient budget (${team.budgetRemaining} remaining)`);

  // Check team size
  if (team.players.length >= rules.teamSize) throw new Error('Team is full');

  // Update current bid
  room.currentBid = {
    amount,
    bidder: userId,
    team: teamId,
    timerEnd: new Date(Date.now() + (room.settings.bidTimer || 30) * 1000)
  };
  await room.save();

  // Reset timer
  startBidTimer(roomId, room.settings.bidTimer || 30);

  // Record bid
  const bid = new Bid({ room: roomId, player: player._id, bidder: userId, team: teamId, amount });
  await bid.save();

  return { success: true, bid: { amount, team: teamId, player: player._id } };
}

async function pauseAuction(roomId) {
  clearTimer(roomId);
  await AuctionRoom.findByIdAndUpdate(roomId, { status: 'paused' });
}

async function resumeAuction(roomId) {
  const room = await AuctionRoom.findById(roomId);
  if (!room) return;
  room.status = 'active';
  const timeLeft = room.currentBid.timerEnd
    ? Math.max(5, Math.floor((new Date(room.currentBid.timerEnd) - Date.now()) / 1000))
    : room.settings.bidTimer || 30;
  await room.save();
  startBidTimer(roomId, timeLeft);
}

async function skipPlayer(roomId) {
  clearTimer(roomId);
  const room = await AuctionRoom.findById(roomId);
  if (!room) return;
  room.currentPlayerIndex++;
  await room.save();
  await advanceToNextPlayer(roomId);
}

module.exports = {
  startAuction,
  placeBid,
  pauseAuction,
  resumeAuction,
  skipPlayer,
  clearTimer,
  advanceToNextPlayer
};
