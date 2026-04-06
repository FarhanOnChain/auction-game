require('dotenv').config();
const express = require('express');
const http = require('http');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');

const authRoutes = require('./routes/auth');
const playerRoutes = require('./routes/players');
const roomRoutes = require('./routes/rooms');
const { setupWebSocket } = require('./websocket/handler');

const app = express();
const server = http.createServer(app);

// Middleware
app.use(cors({ origin: '*' }));
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend/public')));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/players', playerRoutes);
app.use('/api/rooms', roomRoutes);

// Health check
app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date() }));

// Serve frontend for all other routes
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/public/index.html'));
});

// WebSocket
setupWebSocket(server);

// MongoDB connection
mongoose.connect(process.env.MONGODB_URI, {
  serverSelectionTimeoutMS: 10000,
  socketTimeoutMS: 45000,
})
.then(async () => {
  console.log('✅ MongoDB connected');
  // Auto-sync fallback players on startup if DB is empty
  await autoSeedPlayers();
})
.catch(err => {
  console.error('❌ MongoDB connection failed:', err.message);
  console.log('Starting without database...');
});

async function autoSeedPlayers() {
  try {
    const Player = require('./models/Player');
    const cricketCount = await Player.countDocuments({ sport: 'cricket' });
    const footballCount = await Player.countDocuments({ sport: 'football' });

    if (cricketCount === 0) {
      console.log('[Seed] Seeding cricket players...');
      const { getFallbackCricketPlayers } = require('./services/cricketService');
      const players = getFallbackCricketPlayers();
      for (const p of players) {
        try { await Player.create(p); } catch {}
      }
      console.log(`[Seed] Inserted ${players.length} cricket players`);
    }

    if (footballCount === 0) {
      console.log('[Seed] Seeding football players...');
      const { getFallbackFootballPlayers } = require('./services/footballService');
      const players = getFallbackFootballPlayers();
      for (const p of players) {
        try { await Player.create(p); } catch {}
      }
      console.log(`[Seed] Inserted ${players.length} football players`);
    }
  } catch (err) {
    console.error('[Seed] Error:', err.message);
  }
}

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`🚀 Auction Game Server running on http://localhost:${PORT}`);
  console.log(`🔌 WebSocket available at ws://localhost:${PORT}/ws`);
});
