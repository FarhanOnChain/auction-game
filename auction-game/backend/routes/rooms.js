const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const AuctionRoom = require('../models/AuctionRoom');
const Team = require('../models/Team');
const Player = require('../models/Player');
const { authMiddleware, adminMiddleware } = require('./middleware');
const { getRulesForSport, getPlayersBySport } = require('../services/playerService');
const { broadcastToRoom } = require('../websocket/handler');

function generateRoomCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

// Create auction room
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { name, sport, mode = 'auto', settings = {} } = req.body;
    if (!name || !sport) return res.status(400).json({ error: 'name and sport required' });

    const rules = await getRulesForSport(sport);

    let code;
    let attempts = 0;
    do {
      code = generateRoomCode();
      attempts++;
    } while (await AuctionRoom.findOne({ code }) && attempts < 10);

    // Load players for this sport
    const players = await getPlayersBySport(sport);
    
    const room = new AuctionRoom({
      name,
      code,
      sport,
      mode,
      admin: req.user.id,
      settings: {
        maxTeams: settings.maxTeams || 8,
        teamBudget: settings.teamBudget || rules.budget,
        bidTimer: settings.bidTimer || 30,
        minBidIncrement: settings.minBidIncrement || 100000,
        teamSize: settings.teamSize || rules.teamSize
      },
      players: players.map(p => p._id)
    });

    await room.save();

    // Auto-create team for the creator
    const team = new Team({
      name: `${req.user.username}'s Team`,
      owner: req.user.id,
      room: room._id,
      sport,
      budget: room.settings.teamBudget,
      budgetRemaining: room.settings.teamBudget,
      color: '#' + Math.floor(Math.random()*16777215).toString(16).padStart(6, '0')
    });
    await team.save();

    room.teams.push(team._id);
    room.participants.push({ user: req.user.id, team: team._id });
    await room.save();

    res.json({ room: { id: room._id, code: room.code, name: room.name, sport, mode }, team });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get room by code
router.get('/code/:code', authMiddleware, async (req, res) => {
  try {
    const room = await AuctionRoom.findOne({ code: req.params.code })
      .populate('admin', 'username')
      .populate({ path: 'teams', populate: { path: 'owner', select: 'username' } })
      .populate('currentPlayer');

    if (!room) return res.status(404).json({ error: 'Room not found' });
    res.json({ room });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get room by ID
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const room = await AuctionRoom.findById(req.params.id)
      .populate('admin', 'username')
      .populate({ path: 'teams', populate: [{ path: 'owner', select: 'username' }, { path: 'players.player' }] })
      .populate('currentPlayer');

    if (!room) return res.status(404).json({ error: 'Room not found' });
    res.json({ room });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Join room
router.post('/:code/join', authMiddleware, async (req, res) => {
  try {
    const room = await AuctionRoom.findOne({ code: req.params.code });
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (room.status !== 'waiting') return res.status(400).json({ error: 'Room is not accepting players' });

    // Check if already joined
    const alreadyJoined = room.participants.find(p => p.user.toString() === req.user.id);
    if (alreadyJoined) {
      const team = await Team.findById(alreadyJoined.team);
      return res.json({ message: 'Already in room', team });
    }

    if (room.teams.length >= room.settings.maxTeams) {
      return res.status(400).json({ error: 'Room is full' });
    }

    const { teamName, color } = req.body;
    const team = new Team({
      name: teamName || `${req.user.username}'s Team`,
      owner: req.user.id,
      room: room._id,
      sport: room.sport,
      budget: room.settings.teamBudget,
      budgetRemaining: room.settings.teamBudget,
      color: color || '#' + Math.floor(Math.random()*16777215).toString(16).padStart(6, '0')
    });
    await team.save();

    room.teams.push(team._id);
    room.participants.push({ user: req.user.id, team: team._id });
    await room.save();

    broadcastToRoom(room._id.toString(), {
      type: 'team_joined',
      team: { id: team._id, name: team.name, owner: req.user.username, color: team.color }
    });

    res.json({ message: 'Joined room', team });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get all rooms (admin)
router.get('/', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const rooms = await AuctionRoom.find()
      .populate('admin', 'username')
      .sort({ createdAt: -1 })
      .limit(50);
    res.json({ rooms });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update room settings (admin)
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const room = await AuctionRoom.findById(req.params.id);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (room.admin.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized' });
    }
    if (room.status !== 'waiting') return res.status(400).json({ error: 'Cannot edit active room' });

    Object.assign(room.settings, req.body.settings || {});
    if (req.body.name) room.name = req.body.name;
    if (req.body.mode) room.mode = req.body.mode;
    await room.save();
    res.json({ room });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get room results
router.get('/:id/results', authMiddleware, async (req, res) => {
  try {
    const teams = await Team.find({ room: req.params.id })
      .populate({ path: 'players.player' })
      .populate('owner', 'username');
    res.json({ teams });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
