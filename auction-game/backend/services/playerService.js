const Player = require('../models/Player');
const { fetchIPLPlayers } = require('./cricketService');
const { fetchUCLPlayers } = require('./footballService');

const CRICKET_RULES = {
  teamSize: 18,
  budget: 120000000, // 120M
  requiredPositions: { Batsman: 1, WK: 1, 'All-rounder': 1, Pacer: 1, Spinner: 1 }
};

const FOOTBALL_RULES = {
  teamSize: 23,
  budget: 200000000, // 200M
  requiredPositions: { GK: 1, Defender: 1, Midfielder: 1, Forward: 1 }
};

async function syncPlayers(sport) {
  console.log(`[PlayerService] Syncing ${sport} players...`);
  
  let players = [];
  if (sport === 'cricket') {
    players = await fetchIPLPlayers();
  } else if (sport === 'football') {
    players = await fetchUCLPlayers();
  }

  let inserted = 0, updated = 0, errors = 0;

  for (const p of players) {
    try {
      const filter = p.externalId 
        ? { externalId: p.externalId, sport: p.sport }
        : { name: p.name, sport: p.sport, team: p.team };

      const result = await Player.findOneAndUpdate(
        filter,
        { $set: p },
        { upsert: true, new: true }
      );
      if (result.isNew) inserted++;
      else updated++;
    } catch (err) {
      errors++;
      if (err.code !== 11000) { // ignore duplicate key
        console.error(`[PlayerService] Error saving ${p.name}: ${err.message}`);
      }
    }
  }

  console.log(`[PlayerService] ${sport}: inserted=${inserted}, updated=${updated}, errors=${errors}`);
  return { inserted, updated, errors, total: players.length };
}

async function getPlayersBySport(sport, filters = {}) {
  const query = { sport, isActive: true, ...filters };
  return Player.find(query).sort({ rating: -1, basePrice: -1 });
}

async function getRulesForSport(sport) {
  return sport === 'cricket' ? CRICKET_RULES : FOOTBALL_RULES;
}

async function validateTeamComposition(players, sport) {
  const rules = await getRulesForSport(sport);
  const errors = [];

  if (players.length > rules.teamSize) {
    errors.push(`Team exceeds max size of ${rules.teamSize}`);
  }

  // Check required positions
  const positionCounts = {};
  for (const p of players) {
    positionCounts[p.position] = (positionCounts[p.position] || 0) + 1;
  }

  for (const [pos, required] of Object.entries(rules.requiredPositions)) {
    if ((positionCounts[pos] || 0) < required) {
      errors.push(`Need at least ${required} ${pos}`);
    }
  }

  return errors;
}

module.exports = { syncPlayers, getPlayersBySport, getRulesForSport, validateTeamComposition, CRICKET_RULES, FOOTBALL_RULES };
