#!/usr/bin/env node
/**
 * Setup Script — Run once to seed admin user and verify everything works
 * Usage: node setup.js
 */

require('dotenv').config();
const mongoose = require('mongoose');

async function main() {
  console.log('🚀 AuctionArena Setup Script');
  console.log('================================\n');

  // Connect to MongoDB
  console.log('📡 Connecting to MongoDB...');
  try {
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
    console.log('✅ MongoDB connected!\n');
  } catch (err) {
    console.error('❌ MongoDB connection failed:', err.message);
    console.log('\n⚠️  The game will still work with in-memory fallback data.');
    console.log('   Check your MONGODB_URI in .env file.\n');
    process.exit(0);
  }

  const User = require('./models/User');
  const Player = require('./models/Player');

  // Create admin user
  console.log('👤 Creating admin user...');
  try {
    const existing = await User.findOne({ email: 'admin@auction.com' });
    if (existing) {
      console.log('   Admin user already exists (admin@auction.com)');
    } else {
      const admin = new User({
        username: 'admin',
        email: 'admin@auction.com',
        password: 'admin123',
        role: 'admin'
      });
      await admin.save();
      console.log('✅ Admin created: admin@auction.com / admin123');
    }
  } catch (err) {
    console.error('   Admin creation error:', err.message);
  }

  // Seed players
  console.log('\n🏏 Seeding cricket players...');
  try {
    const { getFallbackCricketPlayers } = require('./services/cricketService');
    const players = getFallbackCricketPlayers();
    let added = 0;
    for (const p of players) {
      try {
        await Player.create(p);
        added++;
      } catch {}
    }
    const total = await Player.countDocuments({ sport: 'cricket' });
    console.log(`✅ Cricket: ${added} added, ${total} total in DB`);
  } catch (err) {
    console.error('   Cricket seed error:', err.message);
  }

  console.log('\n⚽ Seeding football players...');
  try {
    const { getFallbackFootballPlayers } = require('./services/footballService');
    const players = getFallbackFootballPlayers();
    let added = 0;
    for (const p of players) {
      try {
        await Player.create(p);
        added++;
      } catch {}
    }
    const total = await Player.countDocuments({ sport: 'football' });
    console.log(`✅ Football: ${added} added, ${total} total in DB`);
  } catch (err) {
    console.error('   Football seed error:', err.message);
  }

  console.log('\n================================');
  console.log('✅ Setup complete!');
  console.log('');
  console.log('🎮 Start the server: npm start');
  console.log('🌐 Open: http://localhost:3001');
  console.log('🔑 Admin login: admin@auction.com / admin123');
  console.log('');

  await mongoose.disconnect();
  process.exit(0);
}

main().catch(err => {
  console.error('Setup failed:', err);
  process.exit(1);
});
