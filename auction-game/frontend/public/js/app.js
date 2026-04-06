// ===== STATE =====
let appState = {
  user: null,
  token: null,
  currentRoom: null,
  myTeam: null,
  myTeamId: null,
  selectedSport: 'cricket',
  selectedMode: 'auto',
  auctionTimer: null,
  timerDuration: 30,
  teamsMap: {},
  currentPlayer: null,
  bidHistory: [],
  mySquad: [],
};

// ===== INIT =====
document.addEventListener('DOMContentLoaded', () => {
  const token = localStorage.getItem('token');
  const user = JSON.parse(localStorage.getItem('user') || 'null');
  if (token && user) {
    appState.token = token;
    appState.user = user;
    showLobby();
  } else {
    showScreen('screen-auth');
  }
  setupAuthTabs();
});

// ===== SCREEN MANAGEMENT =====
function showScreen(screenId) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const screen = document.getElementById(screenId);
  if (screen) screen.classList.add('active');
}

// ===== AUTH =====
function setupAuthTabs() {
  document.querySelectorAll('.auth-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById('tab-' + tab.dataset.tab).classList.add('active');
    });
  });
}

async function handleLogin() {
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const errEl = document.getElementById('auth-error');

  try {
    errEl.classList.add('hidden');
    const data = await API.login(email, password);
    setAuthState(data.token, data.user);
    showLobby();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove('hidden');
  }
}

async function handleRegister() {
  const username = document.getElementById('reg-username').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;
  const errEl = document.getElementById('auth-error');

  try {
    errEl.classList.add('hidden');
    const data = await API.register(username, email, password);
    setAuthState(data.token, data.user);
    showLobby();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove('hidden');
  }
}

function setAuthState(token, user) {
  appState.token = token;
  appState.user = user;
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
}

function handleLogout() {
  wsDisconnect();
  appState = { ...appState, user: null, token: null, currentRoom: null, myTeam: null };
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  showScreen('screen-auth');
}

// ===== LOBBY =====
function showLobby() {
  document.getElementById('lobby-username').textContent = appState.user?.username || '';
  
  const isAdmin = appState.user?.role === 'admin';
  document.getElementById('admin-badge').classList.toggle('hidden', !isAdmin);
  document.querySelectorAll('.admin-only').forEach(el => el.classList.toggle('hidden', !isAdmin));

  showScreen('screen-lobby');
}

function showCreateRoom() {
  document.getElementById('modal-create').classList.remove('hidden');
}
function showJoinRoom() {
  document.getElementById('modal-join').classList.remove('hidden');
}
function showAdminPanel() {
  document.getElementById('modal-admin').classList.remove('hidden');
}
function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

function selectSport(btn, sport) {
  document.querySelectorAll('.sport-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  appState.selectedSport = sport;
}

function selectMode(btn, mode) {
  document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  appState.selectedMode = mode;
}

async function handleCreateRoom() {
  const name = document.getElementById('create-name').value.trim();
  const errEl = document.getElementById('create-error');
  errEl.classList.add('hidden');

  if (!name) {
    errEl.textContent = 'Room name is required';
    errEl.classList.remove('hidden');
    return;
  }

  try {
    const data = await API.createRoom({
      name,
      sport: appState.selectedSport,
      mode: appState.selectedMode,
      settings: {
        maxTeams: parseInt(document.getElementById('create-maxteams').value),
        bidTimer: parseInt(document.getElementById('create-timer').value),
      }
    });

    appState.currentRoom = data.room;
    appState.myTeam = data.team;
    appState.myTeamId = data.team._id;
    closeModal('modal-create');
    enterWaitingRoom(data.room, data.team);
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove('hidden');
  }
}

async function handleJoinRoom() {
  const code = document.getElementById('join-code').value.trim().toUpperCase();
  const teamName = document.getElementById('join-teamname').value.trim();
  const color = document.getElementById('join-color').value;
  const errEl = document.getElementById('join-error');
  errEl.classList.add('hidden');

  if (!code) {
    errEl.textContent = 'Room code is required';
    errEl.classList.remove('hidden');
    return;
  }

  try {
    const data = await API.joinRoom(code, { teamName, color });
    appState.myTeam = data.team;
    appState.myTeamId = data.team._id;

    const roomData = await API.getRoomByCode(code);
    appState.currentRoom = roomData.room;
    closeModal('modal-join');
    enterWaitingRoom(roomData.room, data.team);
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove('hidden');
  }
}

// ===== WAITING ROOM =====
function enterWaitingRoom(room, team) {
  appState.currentRoom = room;
  const code = room.code || room.id;
  document.getElementById('waiting-room-name').textContent = room.name;
  document.getElementById('waiting-code').textContent = room.code;
  document.getElementById('waiting-code2').textContent = room.code;
  document.getElementById('waiting-sport-icon').textContent = room.sport === 'cricket' ? '🏏' : '⚽';
  document.getElementById('waiting-room-info').textContent = `${room.sport.toUpperCase()} · ${room.mode.toUpperCase()} MODE`;

  const isAdmin = room.admin === appState.user.id || room.admin?._id === appState.user.id;
  document.getElementById('waiting-controls').classList.toggle('hidden', !isAdmin);

  showScreen('screen-waiting');
  wsConnect(room.code);
}

function copyRoomCode() {
  const code = document.getElementById('waiting-code2').textContent;
  navigator.clipboard.writeText(code).then(() => showToast('Room code copied!', 'success'));
}

function renderWaitingTeams(teams) {
  const grid = document.getElementById('teams-grid');
  document.getElementById('team-count').textContent = teams.length;
  grid.innerHTML = teams.map(t => `
    <div class="team-card-waiting">
      <div class="team-color-dot" style="background:${t.color || '#4a90e2'}"></div>
      <div class="team-name">${t.name}</div>
      <div class="team-owner">${t.owner || t.ownerName || ''}</div>
    </div>
  `).join('');
}

function adminStartAuction() {
  wsSend({ type: 'admin_start', token: getToken() });
}

// ===== AUCTION ROOM =====
function enterAuctionRoom(roomData, teamsData) {
  document.getElementById('auction-room-name').textContent = appState.currentRoom?.name || '';
  const sportBadge = document.getElementById('auction-sport-badge');
  const sport = appState.currentRoom?.sport || 'cricket';
  sportBadge.textContent = sport === 'cricket' ? '🏏 IPL' : '⚽ UCL';
  sportBadge.className = `sport-badge ${sport}`;
  document.getElementById('auction-username').textContent = appState.user?.username || '';

  const isAdmin = appState.currentRoom?.admin === appState.user?.id ||
                  appState.currentRoom?.admin?._id === appState.user?.id;
  document.getElementById('admin-controls').classList.toggle('hidden', !isAdmin);

  showScreen('screen-auction');
}

// ===== WS EVENT HANDLERS =====
function onRoomState(msg) {
  const { room, teams, myTeamId } = msg;
  appState.myTeamId = myTeamId || appState.myTeamId;
  appState.currentRoom = { ...appState.currentRoom, ...room };

  // Build teams map
  appState.teamsMap = {};
  teams.forEach(t => { appState.teamsMap[t.id] = t; });

  // Update waiting room teams if on that screen
  const waitingScreen = document.getElementById('screen-waiting');
  if (waitingScreen.classList.contains('active')) {
    renderWaitingTeams(teams);
  }

  // Update auction teams if on auction screen
  const auctionScreen = document.getElementById('screen-auction');
  if (auctionScreen.classList.contains('active')) {
    renderAuctionTeams(teams);
  }

  // If room is active, go to auction screen
  if (room.status === 'active' || room.status === 'paused') {
    enterAuctionRoom(room, teams);
    renderAuctionTeams(teams);
    if (room.currentPlayer) {
      // Restore current player
    }
  }

  // Update my budget
  if (myTeamId && appState.teamsMap[myTeamId]) {
    updateMyBudget(appState.teamsMap[myTeamId].budgetRemaining);
  }
}

function onTeamJoined(team) {
  appState.teamsMap[team.id] = team;
  const teams = Object.values(appState.teamsMap);
  renderWaitingTeams(teams);
  showToast(`${team.owner} joined with "${team.name}"`, 'info');
}

function onAuctionStarted() {
  enterAuctionRoom(appState.currentRoom, Object.values(appState.teamsMap));
  updateStatusBanner('active', '▶ AUCTION IS LIVE!');
  showToast('🚀 Auction has started!', 'success');
}

function onNextPlayer(msg) {
  const { player, timerEnd, bidTimer } = msg;
  appState.currentPlayer = player;
  appState.timerDuration = bidTimer || 30;

  hideSoldUnsold();
  showPlayerOnBlock(player);
  updateStatusBanner('active', '▶ AUCTION ACTIVE — PLACE YOUR BIDS');

  // Reset bid input
  document.getElementById('bid-amount').value = '';
  document.getElementById('current-bid-display').textContent = '—';
  document.getElementById('current-bidder-display').textContent = '';

  // Set base price quick bids
  generateQuickBids(player.basePrice);

  // Start timer
  if (timerEnd) {
    const secondsLeft = Math.max(0, Math.floor((new Date(timerEnd) - Date.now()) / 1000));
    startClientTimer(secondsLeft, appState.timerDuration);
  } else {
    startClientTimer(bidTimer || 30, bidTimer || 30);
  }

  showToast(`🔔 Now bidding: ${player.name}`, 'info');
}

function onBidPlaced(bid) {
  const { amount, bidderName, teamId, player, timerEnd } = bid;
  
  // Update current bid display
  document.getElementById('current-bid-display').textContent = formatPrice(amount);
  document.getElementById('current-bidder-display').textContent = `by ${bidderName}`;

  // Highlight current bidder team
  Object.values(appState.teamsMap).forEach(t => {
    const el = document.getElementById(`team-card-${t.id}`);
    if (el) el.classList.toggle('current-bidder', t.id === teamId);
  });

  // Add to bid history
  addBidHistory({ amount, bidder: bidderName, team: teamId });

  // Reset timer
  if (timerEnd) {
    const secondsLeft = Math.max(0, Math.floor((new Date(timerEnd) - Date.now()) / 1000));
    startClientTimer(secondsLeft, appState.timerDuration);
  }

  // Update budget suggest in input
  const minNext = amount + 100000;
  document.getElementById('bid-amount').placeholder = formatPricePlain(minNext);
}

function onPlayerSold(msg) {
  const { player, team, amount } = msg;
  
  clearClientTimer();
  
  // Show sold notification
  document.getElementById('player-on-block').classList.add('hidden');
  const soldEl = document.getElementById('sold-notification');
  soldEl.classList.remove('hidden');
  document.getElementById('sold-details').innerHTML = `
    <strong>${player.name}</strong> sold to <strong style="color:var(--accent)">${team.owner}'s team</strong> for <strong style="color:var(--accent)">${formatPrice(amount)}</strong>
  `;

  // Update team budget in sidebar
  if (appState.teamsMap[team.id]) {
    appState.teamsMap[team.id].budgetRemaining -= amount;
  }

  // If it's my team, add to squad
  if (team.id === appState.myTeamId) {
    appState.mySquad.push({ player, pricePaid: amount });
    renderMySquad();
    updateMyBudget(appState.teamsMap[appState.myTeamId]?.budgetRemaining);
  }

  renderAuctionTeams(Object.values(appState.teamsMap));
  showToast(`🔨 ${player.name} SOLD for ${formatPrice(amount)}!`, 'success');

  // Hide after 3s
  setTimeout(() => {
    soldEl.classList.add('hidden');
  }, 3000);
}

function onAuctionComplete() {
  clearClientTimer();
  updateStatusBanner('completed', '🏆 AUCTION COMPLETE!');
  showToast('🏆 Auction is complete! Check results.', 'success');
  
  // Show results after 2s
  setTimeout(() => loadResults(), 2000);
}

// ===== PLAYER DISPLAY =====
function showPlayerOnBlock(player) {
  document.getElementById('player-on-block').classList.remove('hidden');
  document.getElementById('player-name-display').textContent = player.name;
  document.getElementById('player-team-display').textContent = player.team || '';
  document.getElementById('player-nationality-display').textContent = player.nationality || '';
  document.getElementById('player-position-tag').textContent = player.position?.toUpperCase() || '';
  document.getElementById('base-price-display').textContent = formatPrice(player.basePrice);
  document.getElementById('player-rating-display').textContent = player.rating || '—';

  // Initials
  const initials = player.name.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase();
  document.getElementById('player-initials').textContent = initials;

  // Photo
  const photoEl = document.getElementById('player-photo');
  if (player.imageUrl) {
    photoEl.innerHTML = `<img src="${player.imageUrl}" alt="${player.name}" onerror="this.parentElement.innerHTML='<div class=\\'player-initials\\'>${initials}</div>'"/>`;
  } else {
    photoEl.innerHTML = `<div class="player-initials">${initials}</div>`;
  }

  // Stats
  const statsRow = document.getElementById('player-stats-row');
  const stats = player.stats || {};
  const statItems = [];
  if (stats.goals !== undefined) statItems.push({ key: 'GOALS', val: stats.goals });
  if (stats.assists !== undefined) statItems.push({ key: 'ASSISTS', val: stats.assists });
  if (stats.battingStyle) statItems.push({ key: 'BAT', val: stats.battingStyle.replace('-hand bat','') });
  if (stats.bowlingStyle) statItems.push({ key: 'BOWL', val: stats.bowlingStyle.split(' ').pop() });
  if (stats.appearances) statItems.push({ key: 'APPS', val: stats.appearances });

  statsRow.innerHTML = statItems.slice(0, 4).map(s => `
    <div class="player-stat">
      <div class="stat-val">${s.val}</div>
      <div class="stat-key">${s.key}</div>
    </div>
  `).join('');
}

function hideSoldUnsold() {
  document.getElementById('sold-notification').classList.add('hidden');
  document.getElementById('unsold-notification').classList.add('hidden');
}

// ===== TIMER =====
function startClientTimer(seconds, total) {
  clearClientTimer();
  let remaining = seconds;
  updateTimerUI(remaining, total);

  appState.auctionTimer = setInterval(() => {
    remaining--;
    updateTimerUI(remaining, total);
    if (remaining <= 0) {
      clearClientTimer();
    }
  }, 1000);
}

function clearClientTimer() {
  if (appState.auctionTimer) {
    clearInterval(appState.auctionTimer);
    appState.auctionTimer = null;
  }
}

function updateTimerUI(remaining, total) {
  const display = document.getElementById('timer-display');
  const circle = document.getElementById('timer-circle');
  if (!display || !circle) return;

  display.textContent = remaining;
  const circumference = 276;
  const progress = remaining / (total || 30);
  circle.style.strokeDashoffset = circumference * (1 - progress);
  circle.classList.toggle('urgent', remaining <= 10);

  if (remaining <= 10) {
    display.style.color = 'var(--accent2)';
  } else {
    display.style.color = 'var(--text-primary)';
  }
}

// ===== BIDDING =====
function generateQuickBids(basePrice) {
  const container = document.getElementById('quick-bids');
  const bids = [
    basePrice,
    Math.round(basePrice * 1.25),
    Math.round(basePrice * 1.5),
    Math.round(basePrice * 2),
  ];
  container.innerHTML = bids.map(b => `
    <button class="quick-bid-btn" onclick="setQuickBid(${b})">${formatPrice(b)}</button>
  `).join('');
}

function setQuickBid(amount) {
  document.getElementById('bid-amount').value = amount / 1000000;
}

function placeBid() {
  const inputVal = parseFloat(document.getElementById('bid-amount').value);
  if (!inputVal || inputVal <= 0) {
    showToast('Enter a valid bid amount', 'error');
    return;
  }
  const amount = Math.round(inputVal * 1000000); // Convert M to actual
  wsSend({ type: 'place_bid', token: getToken(), amount });
}

// ===== RENDER TEAMS =====
function renderAuctionTeams(teams) {
  const list = document.getElementById('auction-teams-list');
  list.innerHTML = teams.map(t => {
    const isMyTeam = t.id === appState.myTeamId;
    return `
      <div class="auction-team-card ${isMyTeam ? 'my-team' : ''}" id="team-card-${t.id}">
        <div class="team-card-header">
          <div class="team-dot" style="background:${t.color || '#4a90e2'}"></div>
          <div class="team-card-name">${t.name}</div>
          ${isMyTeam ? '<span class="team-my-label">YOU</span>' : ''}
        </div>
        <div class="team-card-budget">Budget: <span>${formatPrice(t.budgetRemaining)}</span></div>
        <div class="team-card-count">${t.playerCount || 0} players</div>
      </div>
    `;
  }).join('');

  if (appState.myTeamId && appState.teamsMap[appState.myTeamId]) {
    updateMyBudget(appState.teamsMap[appState.myTeamId].budgetRemaining);
  }
}

function updateMyBudget(budget) {
  const el = document.getElementById('my-budget-display');
  if (el) el.textContent = formatPrice(budget);
}

// ===== BID HISTORY =====
function addBidHistory(bid) {
  appState.bidHistory.unshift(bid);
  if (appState.bidHistory.length > 20) appState.bidHistory.pop();
  renderBidHistory();
}

function renderBidHistory() {
  const list = document.getElementById('bid-history-list');
  list.innerHTML = appState.bidHistory.map((bid, i) => `
    <div class="bid-entry ${i === 0 ? 'winning' : ''}">
      <span class="bid-entry-amount">${formatPrice(bid.amount)}</span>
      <span class="bid-entry-bidder"> — ${bid.bidder}</span>
    </div>
  `).join('');
}

// ===== MY SQUAD =====
function renderMySquad() {
  const list = document.getElementById('my-squad-list');
  list.innerHTML = appState.mySquad.map(item => `
    <div class="squad-player">
      <div>
        <div class="squad-player-name">${item.player.name}</div>
        <div class="squad-player-pos">${item.player.position}</div>
      </div>
      <div class="squad-player-price">${formatPrice(item.pricePaid)}</div>
    </div>
  `).join('');
}

// ===== STATUS BANNER =====
function updateStatusBanner(state, text) {
  const banner = document.getElementById('auction-status-banner');
  banner.className = `status-banner ${state}`;
  banner.textContent = text;
}

// ===== RESULTS =====
async function loadResults() {
  try {
    const roomId = appState.currentRoom?.id || appState.currentRoom?._id;
    const data = await API.getRoomResults(roomId);
    renderResults(data.teams);
    showScreen('screen-results');
  } catch (err) {
    showToast('Could not load results: ' + err.message, 'error');
  }
}

function renderResults(teams) {
  const content = document.getElementById('results-content');
  content.innerHTML = `
    <h2 style="font-family:var(--font-display);font-size:2rem;margin-bottom:0.5rem">🏆 AUCTION RESULTS</h2>
    <p style="color:var(--text-secondary);margin-bottom:2rem">${appState.currentRoom?.name || ''}</p>
    <div class="results-grid">
      ${teams.map(team => `
        <div class="result-team-card">
          <div class="result-team-header" style="border-left: 4px solid ${team.color || '#4a90e2'}">
            <div>
              <div class="result-team-name">${team.name}</div>
              <div class="result-team-owner">@${team.owner?.username || ''}</div>
            </div>
            <div class="result-team-budget">₹${formatPricePlain(team.budgetRemaining)} left</div>
          </div>
          <div class="result-player-list">
            ${(team.players || []).map(p => `
              <div class="result-player">
                <div>
                  <span class="squad-player-name">${p.player?.name || 'Unknown'}</span>
                  <span class="result-player-pos"> · ${p.player?.position || ''}</span>
                </div>
                <div class="result-player-price">${formatPrice(p.pricePaid)}</div>
              </div>
            `).join('')}
            ${team.players?.length === 0 ? '<p style="color:var(--text-muted);font-size:0.8rem;padding:0.5rem">No players acquired</p>' : ''}
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

// ===== ADMIN PANEL =====
function switchAdminTab(tab, btn) {
  document.querySelectorAll('.admin-tab').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.admin-tab-content').forEach(c => c.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById(`admin-tab-${tab}`).classList.add('active');

  if (tab === 'rooms') loadAdminRooms();
}

async function syncPlayers(sport) {
  const resultEl = document.getElementById('sync-result');
  resultEl.textContent = `Syncing ${sport} players...`;
  resultEl.classList.remove('hidden');
  try {
    const data = await API.syncPlayers(sport);
    const r = data.results;
    let text = `✅ Sync complete!\n`;
    if (r.cricket) text += `Cricket: ${r.cricket.total} fetched, ${r.cricket.inserted} new\n`;
    if (r.football) text += `Football: ${r.football.total} fetched, ${r.football.inserted} new`;
    resultEl.textContent = text;
    showToast('Player sync complete!', 'success');
  } catch (err) {
    resultEl.textContent = `❌ Error: ${err.message}`;
    showToast('Sync failed: ' + err.message, 'error');
  }
}

async function addManualPlayer() {
  const data = {
    name: document.getElementById('mp-name').value.trim(),
    sport: document.getElementById('mp-sport').value,
    position: document.getElementById('mp-position').value,
    team: document.getElementById('mp-team').value.trim(),
    nationality: document.getElementById('mp-nation').value.trim(),
    age: parseInt(document.getElementById('mp-age').value),
    rating: parseInt(document.getElementById('mp-rating').value),
    basePrice: parseFloat(document.getElementById('mp-price').value) * 1000000,
  };

  const resultEl = document.getElementById('manual-result');
  try {
    await API.addManualPlayer(data);
    resultEl.textContent = `✅ ${data.name} added successfully!`;
    resultEl.classList.remove('hidden');
    showToast('Player added!', 'success');
  } catch (err) {
    resultEl.textContent = `❌ ${err.message}`;
    resultEl.classList.remove('hidden');
  }
}

async function loadAdminRooms() {
  const list = document.getElementById('admin-rooms-list');
  list.innerHTML = '<p style="color:var(--text-muted)">Loading...</p>';
  try {
    const data = await API.getAllRooms();
    list.innerHTML = data.rooms.map(r => `
      <div class="admin-room-row">
        <div class="room-row-info">
          <div>${r.name} <span class="room-row-code">${r.code}</span></div>
          <div style="color:var(--text-muted);font-size:0.75rem">${r.sport} · ${r.mode} · ${r.teams?.length || 0} teams</div>
        </div>
        <span class="room-row-status status-${r.status}">${r.status.toUpperCase()}</span>
      </div>
    `).join('');
  } catch (err) {
    list.innerHTML = `<p style="color:var(--accent2)">${err.message}</p>`;
  }
}

// ===== UTILS =====
function formatPrice(amount) {
  if (!amount && amount !== 0) return '—';
  if (amount >= 1000000) return `₹${(amount / 1000000).toFixed(1)}M`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(0)}K`;
  return `₹${amount}`;
}

function formatPricePlain(amount) {
  if (!amount && amount !== 0) return '0';
  if (amount >= 1000000) return `${(amount / 1000000).toFixed(1)}M`;
  if (amount >= 1000) return `${(amount / 1000).toFixed(0)}K`;
  return `${amount}`;
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    toast.style.transition = 'all 0.3s';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// Close modals on backdrop click
document.addEventListener('click', (e) => {
  if (e.target.classList.contains('modal')) {
    e.target.classList.add('hidden');
  }
});

// Enter key for auth
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const authScreen = document.getElementById('screen-auth');
    if (authScreen.classList.contains('active')) {
      const loginTab = document.getElementById('tab-login');
      if (loginTab.classList.contains('active')) handleLogin();
      else handleRegister();
    }
  }
});

window.showScreen = showScreen;
window.showToast = showToast;
