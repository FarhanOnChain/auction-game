const WebSocket = require('ws');
const jwt = require('jsonwebtoken');
const AuctionRoom = require('../models/AuctionRoom');
const Team = require('../models/Team');
const Player = require('../models/Player');
const { placeBid, startAuction, pauseAuction, resumeAuction, skipPlayer } = require('../services/auctionService');

// Map: roomId -> Set of WebSocket clients
const roomClients = new Map();
// Map: ws -> { userId, username, roomId, teamId }
const clientMeta = new Map();

function setupWebSocket(server) {
  const wss = new WebSocket.Server({ server, path: '/ws' });

  wss.on('connection', async (ws, req) => {
    console.log('[WS] New connection');
    
    ws.on('message', async (rawMsg) => {
      let msg;
      try {
        msg = JSON.parse(rawMsg);
      } catch {
        ws.send(JSON.stringify({ type: 'error', message: 'Invalid JSON' }));
        return;
      }

      await handleMessage(ws, msg);
    });

    ws.on('close', () => {
      const meta = clientMeta.get(ws);
      if (meta?.roomId) {
        const clients = roomClients.get(meta.roomId);
        if (clients) clients.delete(ws);
        broadcastToRoom(meta.roomId, {
          type: 'user_left',
          username: meta.username
        }, ws);
      }
      clientMeta.delete(ws);
    });

    ws.on('error', (err) => {
      console.error('[WS] Error:', err.message);
    });

    ws.send(JSON.stringify({ type: 'connected', message: 'Connected to auction server' }));
  });

  return wss;
}

async function handleMessage(ws, msg) {
  const { type, token, roomCode } = msg;

  // Authenticate
  let user = null;
  if (token) {
    try {
      user = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      ws.send(JSON.stringify({ type: 'error', message: 'Invalid token' }));
      return;
    }
  }

  switch (type) {
    case 'join_room': {
      if (!user) { ws.send(JSON.stringify({ type: 'error', message: 'Auth required' })); return; }
      
      const room = await AuctionRoom.findOne({ code: roomCode })
        .populate('currentPlayer')
        .populate({ path: 'teams', populate: { path: 'owner', select: 'username' } })
        .populate({ path: 'participants.user', select: 'username' });

      if (!room) { ws.send(JSON.stringify({ type: 'error', message: 'Room not found' })); return; }

      // Find user's team
      const participant = room.participants.find(p => p.user?._id?.toString() === user.id);
      const teamId = participant?.team?.toString();

      // Register client
      if (!roomClients.has(room._id.toString())) {
        roomClients.set(room._id.toString(), new Set());
      }
      roomClients.get(room._id.toString()).add(ws);
      clientMeta.set(ws, { userId: user.id, username: user.username, roomId: room._id.toString(), teamId });

      // Send room state
      const teams = await Team.find({ room: room._id })
        .populate({ path: 'players.player', select: 'name position rating' })
        .populate({ path: 'owner', select: 'username' });

      ws.send(JSON.stringify({
        type: 'room_state',
        room: {
          id: room._id,
          name: room.name,
          sport: room.sport,
          status: room.status,
          currentPlayer: room.currentPlayer,
          currentBid: room.currentBid,
          settings: room.settings
        },
        teams: teams.map(t => ({
          id: t._id,
          name: t.name,
          owner: t.owner?.username,
          budgetRemaining: t.budgetRemaining,
          playerCount: t.players.length,
          color: t.color,
          isMyTeam: t.owner?._id?.toString() === user.id
        })),
        myTeamId: teamId
      }));

      // Notify others
      broadcastToRoom(room._id.toString(), {
        type: 'user_joined',
        username: user.username
      }, ws);

      break;
    }

    case 'place_bid': {
      if (!user) { ws.send(JSON.stringify({ type: 'error', message: 'Auth required' })); return; }
      const meta = clientMeta.get(ws);
      if (!meta) { ws.send(JSON.stringify({ type: 'error', message: 'Not in a room' })); return; }

      const { amount } = msg;
      const room = await AuctionRoom.findOne({ code: roomCode || '' }).select('_id');
      const roomId = room?._id || meta.roomId;

      try {
        const result = await placeBid(roomId, user.id, meta.teamId, amount);
        const currentRoom = await AuctionRoom.findById(roomId).populate('currentPlayer');
        
        broadcastToRoom(meta.roomId, {
          type: 'bid_placed',
          bid: {
            amount,
            bidderName: user.username,
            teamId: meta.teamId,
            player: currentRoom.currentPlayer?.name,
            timerEnd: currentRoom.currentBid.timerEnd
          }
        });
      } catch (err) {
        ws.send(JSON.stringify({ type: 'bid_error', message: err.message }));
      }
      break;
    }

    case 'admin_start': {
      if (!user) { ws.send(JSON.stringify({ type: 'error', message: 'Auth required' })); return; }
      const meta = clientMeta.get(ws);
      if (!meta) return;

      const room = await AuctionRoom.findById(meta.roomId);
      if (!room || room.admin.toString() !== user.id) {
        ws.send(JSON.stringify({ type: 'error', message: 'Not admin' }));
        return;
      }

      try {
        await startAuction(meta.roomId, createBidEndCallback(meta.roomId));
        broadcastToRoom(meta.roomId, { type: 'auction_started' });
      } catch (err) {
        ws.send(JSON.stringify({ type: 'error', message: err.message }));
      }
      break;
    }

    case 'admin_pause': {
      const meta = clientMeta.get(ws);
      if (!meta) return;
      const room = await AuctionRoom.findById(meta.roomId);
      if (room?.admin.toString() === user?.id) {
        await pauseAuction(meta.roomId);
        broadcastToRoom(meta.roomId, { type: 'auction_paused' });
      }
      break;
    }

    case 'admin_resume': {
      const meta = clientMeta.get(ws);
      if (!meta) return;
      const room = await AuctionRoom.findById(meta.roomId);
      if (room?.admin.toString() === user?.id) {
        await resumeAuction(meta.roomId);
        broadcastToRoom(meta.roomId, { type: 'auction_resumed' });
      }
      break;
    }

    case 'admin_skip': {
      const meta = clientMeta.get(ws);
      if (!meta) return;
      const room = await AuctionRoom.findById(meta.roomId);
      if (room?.admin.toString() === user?.id) {
        await skipPlayer(meta.roomId);
      }
      break;
    }

    case 'ping':
      ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
      break;

    default:
      ws.send(JSON.stringify({ type: 'error', message: `Unknown message type: ${type}` }));
  }
}

function createBidEndCallback(roomId) {
  return async (roomId, player, bid, isComplete, isSale) => {
    if (isComplete) {
      broadcastToRoom(roomId, { type: 'auction_complete', message: 'Auction has ended!' });
      return;
    }

    if (isSale && player && bid) {
      const team = await Team.findById(bid.team).populate('owner', 'username');
      broadcastToRoom(roomId, {
        type: 'player_sold',
        player: { id: player._id, name: player.name, position: player.position },
        team: { id: bid.team, name: team?.name, owner: team?.owner?.username },
        amount: bid.amount
      });
    }

    // Send next player
    if (player && !isSale) {
      const room = await AuctionRoom.findById(roomId).populate('currentPlayer');
      broadcastToRoom(roomId, {
        type: 'next_player',
        player: {
          id: room.currentPlayer?._id,
          name: room.currentPlayer?.name,
          position: room.currentPlayer?.position,
          rating: room.currentPlayer?.rating,
          basePrice: room.currentPlayer?.basePrice,
          team: room.currentPlayer?.team,
          nationality: room.currentPlayer?.nationality,
          stats: room.currentPlayer?.stats,
          imageUrl: room.currentPlayer?.imageUrl
        },
        timerEnd: room.currentBid?.timerEnd,
        bidTimer: room.settings?.bidTimer || 30
      });
    }
  };
}

function broadcastToRoom(roomId, message, excludeWs = null) {
  const clients = roomClients.get(roomId?.toString());
  if (!clients) return;
  const data = JSON.stringify(message);
  for (const client of clients) {
    if (client !== excludeWs && client.readyState === WebSocket.OPEN) {
      client.send(data);
    }
  }
}

function getRoomClientCount(roomId) {
  return roomClients.get(roomId?.toString())?.size || 0;
}

module.exports = { setupWebSocket, broadcastToRoom, getRoomClientCount };
