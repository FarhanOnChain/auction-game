# ⚡ AuctionArena — Multiplayer Sports Auction Game

A real-time multiplayer sports auction game inspired by IPL-style auctions and football transfers. Build your dream squad through live bidding with WebSocket-powered real-time updates.

---

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- MongoDB Atlas account (connection string pre-configured)

### Installation & Run

```bash
cd backend
npm install
npm start
```

Open browser at: **http://localhost:3001**

---

## 📁 Project Structure

```
auction-game/
├── backend/
│   ├── server.js              # Express + HTTP + WebSocket server
│   ├── .env                   # API keys & MongoDB URI
│   ├── models/
│   │   ├── User.js            # User accounts
│   │   ├── Player.js          # Cricket & football players
│   │   ├── Team.js            # Auction teams
│   │   ├── AuctionRoom.js     # Rooms with settings
│   │   └── Bid.js             # Bid history
│   ├── routes/
│   │   ├── auth.js            # /api/auth (login, register)
│   │   ├── players.js         # /api/players (CRUD, sync, manual)
│   │   ├── rooms.js           # /api/rooms (create, join, results)
│   │   └── middleware.js      # JWT auth & admin check
│   ├── services/
│   │   ├── cricketService.js  # IPL API + 46 fallback players
│   │   ├── footballService.js # UCL API + 52 fallback players
│   │   ├── playerService.js   # DB sync + rules engine
│   │   └── auctionService.js  # Core bidding logic + timers
│   └── websocket/
│       └── handler.js         # Real-time WS event handling
└── frontend/
    └── public/
        ├── index.html         # Single-page app
        ├── css/main.css       # Stadium theme UI
        └── js/
            ├── api.js         # REST API client
            ├── ws.js          # WebSocket client
            └── app.js         # Full UI application logic
```

---

## 🎮 How to Play

### 1. Register / Login
- Create an account or use demo: `admin@auction.com` / `admin123`

### 2. Create a Room (Admin)
- Choose sport: **IPL Cricket** or **UCL Football**
- Choose mode: **Auto** (live API data) or **Manual** (admin-entered players)
- Set max teams, bid timer
- Share the 6-character room code with friends

### 3. Join a Room
- Enter the room code
- Name your team and pick a color

### 4. Auction Starts
- Admin clicks **START AUCTION**
- Players appear one by one on the block
- Place bids before the timer expires
- Highest bidder wins the player

### 5. Rules Enforced
| Sport | Budget | Team Size | Required Positions |
|-------|--------|-----------|-------------------|
| Cricket (IPL) | ₹120M | 18 players | Batsman, WK, All-rounder, Pacer, Spinner |
| Football (UCL) | ₹200M | 23 players | GK, Defender, Midfielder, Forward |

---

## ⚙️ Game Features

### Auction Mechanics
- **Real-time WebSocket bidding** — all users see bids instantly
- **Countdown timer** per player (configurable 10-120 seconds)
- **Timer resets** on each new bid
- **Minimum bid increment**: ₹100K
- **Budget validation**: can't bid more than you have
- **Auto-advance**: next player appears automatically after sale
- **Admin controls**: pause, resume, skip player

### Player Pricing
**Cricket:**
- Rating ≥ 85 → ₹2M base price
- Rating 70-84 → ₹1M base price
- Rating < 70 → ₹200K base price

**Football:**
- Rating ≥ 87 → ₹10M base price
- Rating 78-86 → ₹5M base price
- Rating < 78 → ₹1M base price

---

## 🔌 API Reference

### Auth
```
POST /api/auth/register  { username, email, password }
POST /api/auth/login     { email, password }
```

### Players
```
GET  /api/players              ?sport=cricket&position=Batsman
POST /api/players/sync         { sport: 'cricket'|'football'|'both' }  [admin]
POST /api/players/manual       { name, sport, position, rating, ... }   [admin]
POST /api/players/manual/bulk  { players: [...] }                        [admin]
```

### Rooms
```
POST /api/rooms              { name, sport, mode, settings }
GET  /api/rooms/code/:code   Get room by 6-char code
POST /api/rooms/:code/join   { teamName, color }
GET  /api/rooms/:id          Full room state
GET  /api/rooms/:id/results  Final team squads
```

---

## 🔌 WebSocket Protocol

Connect to: `ws://localhost:3001/ws`

### Client → Server Messages
```json
{ "type": "join_room",   "token": "jwt", "roomCode": "ABC123" }
{ "type": "place_bid",   "token": "jwt", "amount": 2500000 }
{ "type": "admin_start", "token": "jwt" }
{ "type": "admin_pause", "token": "jwt" }
{ "type": "admin_resume","token": "jwt" }
{ "type": "admin_skip",  "token": "jwt" }
{ "type": "ping" }
```

### Server → Client Messages
```json
{ "type": "room_state",   "room": {...}, "teams": [...] }
{ "type": "auction_started" }
{ "type": "next_player",  "player": {...}, "timerEnd": "...", "bidTimer": 30 }
{ "type": "bid_placed",   "bid": { "amount": 2500000, "bidderName": "..." } }
{ "type": "player_sold",  "player": {...}, "team": {...}, "amount": 2500000 }
{ "type": "auction_complete" }
{ "type": "auction_paused" }
{ "type": "auction_resumed" }
```

---

## 🔧 Admin Panel

Access via the **ADMIN PANEL** button (admin accounts only):

1. **Sync Players** — fetch from IPL / UCL APIs and store in MongoDB
2. **Add Player** — manually add a player with custom stats and price
3. **All Rooms** — view all active/completed auction rooms

### Creating an Admin Account
```bash
# Register via API
curl -X POST http://localhost:3001/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","email":"admin@auction.com","password":"admin123","role":"admin"}'
```

---

## 🌐 API Keys Configured

| Service | Key | Endpoint |
|---------|-----|----------|
| Cricket (Cricbuzz via RapidAPI) | `f9ac66a4-...` | cricbuzz-cricket.p.rapidapi.com |
| Football (API-Sports) | `28ae8e6a...` | v3.football.api-sports.io |

**Fallback**: If APIs fail, 46 cricket + 52 football players are seeded from built-in data automatically on first startup.

---

## 🗄️ MongoDB Collections

| Collection | Purpose |
|-----------|---------|
| `users` | Player accounts with hashed passwords |
| `players` | All cricket/football players (API or manual) |
| `teams` | Auction teams with budgets and squads |
| `auctionrooms` | Rooms with settings, current state |
| `bids` | Full bid history per room/player |

---

## 🎨 UI Theme

- **Stadium atmosphere** — dark theme with floodlight effects
- **Bebas Neue** display font for impactful headings
- **Color-coded teams** with custom team colors
- **Live countdown ring** timer per player
- **Sold/Unsold** animated notifications
- **Bid history** sidebar with live updates
- **My Squad** panel with acquired players

---

## 🔒 Security

- Passwords hashed with **bcryptjs**
- Authentication via **JWT** (7-day expiry)
- Admin routes protected by role check
- WebSocket messages verified with JWT token
- Budget validation server-side (can't be bypassed)
