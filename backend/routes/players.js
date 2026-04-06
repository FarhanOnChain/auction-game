const express = require('express');
const router = express.Router();
const Player = require('../models/Player');
const { syncPlayers, getPlayersBySport } = require('../services/playerService');
const { authMiddleware, adminMiddleware } = require('./middleware');

// Get players for a sport
router.get('/', async (req, res) => {
  try {
    const { sport, position, page = 1, limit = 50 } = req.query;
    const query = { isActive: true };
    if (sport) query.sport = sport;
    if (position) query.position = position;

    const players = await Player.find(query)
      .sort({ rating: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await Player.countDocuments(query);
    res.json({ players, total, page: parseInt(page) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Sync players from APIs (admin only)
router.post('/sync', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { sport } = req.body;
    if (!sport || !['cricket', 'football', 'both'].includes(sport)) {
      return res.status(400).json({ error: 'Invalid sport' });
    }

    const results = {};
    if (sport === 'cricket' || sport === 'both') {
      results.cricket = await syncPlayers('cricket');
    }
    if (sport === 'football' || sport === 'both') {
      results.football = await syncPlayers('football');
    }

    res.json({ message: 'Sync completed', results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add player manually (admin only)
router.post('/manual', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { name, sport, position, team, nationality, age, rating, basePrice, stats } = req.body;
    if (!name || !sport || !position) {
      return res.status(400).json({ error: 'name, sport, position required' });
    }

    const player = new Player({
      name, sport, position, team, nationality, age, rating,
      basePrice: basePrice || (rating >= 85 ? 2000000 : rating >= 70 ? 1000000 : 200000),
      stats: stats || {},
      source: 'manual'
    });
    await player.save();
    res.json({ player });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Bulk add players manually
router.post('/manual/bulk', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { players } = req.body;
    if (!Array.isArray(players)) return res.status(400).json({ error: 'players array required' });

    const results = { inserted: 0, errors: [] };
    for (const p of players) {
      try {
        const player = new Player({ ...p, source: 'manual' });
        await player.save();
        results.inserted++;
      } catch (err) {
        results.errors.push({ player: p.name, error: err.message });
      }
    }
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update player
router.put('/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const player = await Player.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!player) return res.status(404).json({ error: 'Player not found' });
    res.json({ player });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete player
router.delete('/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    await Player.findByIdAndDelete(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
