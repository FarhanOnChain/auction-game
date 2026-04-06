const axios = require('axios');

const CRICKET_API_KEY = process.env.CRICKET_API_KEY;
const MAX_RETRIES = 3;

// IPL team IDs for 2024 season (cricbuzz IDs)
const IPL_TEAMS = [
  { id: '58', name: 'Mumbai Indians' },
  { id: '59', name: 'Chennai Super Kings' },
  { id: '62', name: 'Royal Challengers Bangalore' },
  { id: '63', name: 'Kolkata Knight Riders' },
  { id: '64', name: 'Delhi Capitals' },
  { id: '65', name: 'Rajasthan Royals' },
  { id: '66', name: 'Punjab Kings' },
  { id: '255', name: 'Sunrisers Hyderabad' },
  { id: '1670', name: 'Gujarat Titans' },
  { id: '3652', name: 'Lucknow Super Giants' }
];

// Valid cricket positions
const VALID_POSITIONS = ['Batsman', 'WK-Batsman', 'Wicket Keeper', 'All-rounder', 'Bowling All-rounder', 'Batting All-rounder', 'Fast Bowler', 'Medium Fast', 'Spin Bowler', 'Left-arm Spin', 'Right-arm Spin', 'Off Spin', 'Leg Spin'];

function normalizePosition(role) {
  if (!role) return null;
  const r = role.toLowerCase();
  if (r.includes('wicket') || r.includes('wk')) return 'WK';
  if (r.includes('all-round') || r.includes('allround')) return 'All-rounder';
  if (r.includes('bat')) return 'Batsman';
  if (r.includes('fast') || r.includes('pace') || r.includes('medium')) return 'Pacer';
  if (r.includes('spin') || r.includes('off') || r.includes('leg')) return 'Spinner';
  return null;
}

function assignBasePrice(rating) {
  if (rating >= 85) return 2000000;   // 2M
  if (rating >= 70) return 1000000;   // 1M
  return 200000;                       // 200k
}

function estimateRating(player) {
  // Estimate rating from available stats or default
  let rating = 65;
  if (player.intlTeam && player.intlTeam !== '') rating += 10;
  if (player.battingStyle || player.bowlingStyle) rating += 5;
  // Top known players
  const topPlayers = ['virat kohli', 'rohit sharma', 'ms dhoni', 'jasprit bumrah', 
    'hardik pandya', 'kkr', 'kl rahul', 'rishabh pant', 'suryakumar yadav',
    'pat cummins', 'mitchell starc', 'david warner', 'glen maxwell', 'ab de villiers',
    'rashid khan', 'jos buttler', 'quinton de kock', 'faf du plessis'];
  if (topPlayers.some(tp => player.name?.toLowerCase().includes(tp))) rating = 90;
  return Math.min(rating, 95);
}

async function fetchWithRetry(url, headers, retries = MAX_RETRIES) {
  for (let i = 0; i < retries; i++) {
    try {
      const response = await axios.get(url, { headers, timeout: 10000 });
      return response.data;
    } catch (err) {
      console.error(`[Cricket API] Attempt ${i+1} failed: ${err.message}`);
      if (i === retries - 1) throw err;
      await new Promise(r => setTimeout(r, 1000 * (i + 1)));
    }
  }
}

async function fetchIPLPlayers() {
  console.log('[Cricket] Starting IPL player fetch...');
  const players = [];
  
  // Try cricbuzz via RapidAPI
  const headers = {
    'X-RapidAPI-Key': CRICKET_API_KEY,
    'X-RapidAPI-Host': 'cricbuzz-cricket.p.rapidapi.com'
  };

  for (const team of IPL_TEAMS) {
    try {
      const data = await fetchWithRetry(
        `https://cricbuzz-cricket.p.rapidapi.com/teams/v1/${team.id}/players`,
        headers
      );
      
      const playerList = data?.player || [];
      for (const p of playerList) {
        const pos = normalizePosition(p.role);
        if (!pos) continue;
        
        const rating = estimateRating(p);
        players.push({
          name: p.name || p.fullName,
          sport: 'cricket',
          position: pos,
          team: team.name,
          nationality: p.intlTeam || '',
          age: p.dob ? Math.floor((Date.now() - new Date(p.dob)) / 31536000000) : null,
          rating,
          basePrice: assignBasePrice(rating),
          stats: {
            role: p.role || '',
            battingStyle: p.battingStyle || '',
            bowlingStyle: p.bowlingStyle || '',
            intlTeam: p.intlTeam || ''
          },
          imageUrl: p.faceImageId ? `https://cricbuzz-cricket.p.rapidapi.com/img/v1/i1/c${p.faceImageId}/i.jpg` : '',
          externalId: String(p.id),
          source: 'api'
        });
      }
      console.log(`[Cricket] Fetched ${playerList.length} players from ${team.name}`);
      await new Promise(r => setTimeout(r, 200)); // rate limit
    } catch (err) {
      console.error(`[Cricket] Failed to fetch ${team.name}: ${err.message}`);
    }
  }

  // If API failed, use fallback player data
  if (players.length === 0) {
    console.log('[Cricket] Using fallback player data...');
    return getFallbackCricketPlayers();
  }

  console.log(`[Cricket] Total fetched: ${players.length} players`);
  return players;
}

function getFallbackCricketPlayers() {
  return [
    // Top Batsmen
    { name: 'Virat Kohli', sport: 'cricket', position: 'Batsman', team: 'Royal Challengers Bangalore', nationality: 'India', age: 35, rating: 95, basePrice: 2000000, stats: { battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm medium' }, externalId: 'fb_vk18', source: 'manual' },
    { name: 'Rohit Sharma', sport: 'cricket', position: 'Batsman', team: 'Mumbai Indians', nationality: 'India', age: 37, rating: 93, basePrice: 2000000, stats: { battingStyle: 'Right-hand bat' }, externalId: 'fb_rs45', source: 'manual' },
    { name: 'Suryakumar Yadav', sport: 'cricket', position: 'Batsman', team: 'Mumbai Indians', nationality: 'India', age: 33, rating: 90, basePrice: 2000000, stats: { battingStyle: 'Right-hand bat' }, externalId: 'fb_sky63', source: 'manual' },
    { name: 'KL Rahul', sport: 'cricket', position: 'WK', team: 'Lucknow Super Giants', nationality: 'India', age: 32, rating: 88, basePrice: 2000000, stats: { battingStyle: 'Right-hand bat' }, externalId: 'fb_klr1', source: 'manual' },
    { name: 'Jos Buttler', sport: 'cricket', position: 'WK', team: 'Rajasthan Royals', nationality: 'England', age: 33, rating: 88, basePrice: 2000000, stats: { battingStyle: 'Right-hand bat' }, externalId: 'fb_jb16', source: 'manual' },
    { name: 'Shubman Gill', sport: 'cricket', position: 'Batsman', team: 'Gujarat Titans', nationality: 'India', age: 24, rating: 85, basePrice: 2000000, stats: { battingStyle: 'Right-hand bat' }, externalId: 'fb_sg77', source: 'manual' },
    { name: 'Faf du Plessis', sport: 'cricket', position: 'Batsman', team: 'Royal Challengers Bangalore', nationality: 'South Africa', age: 39, rating: 84, basePrice: 2000000, stats: { battingStyle: 'Right-hand bat' }, externalId: 'fb_fdp17', source: 'manual' },
    { name: 'David Warner', sport: 'cricket', position: 'Batsman', team: 'Delhi Capitals', nationality: 'Australia', age: 37, rating: 85, basePrice: 2000000, stats: { battingStyle: 'Left-hand bat' }, externalId: 'fb_dw31', source: 'manual' },
    { name: 'Yashasvi Jaiswal', sport: 'cricket', position: 'Batsman', team: 'Rajasthan Royals', nationality: 'India', age: 22, rating: 83, basePrice: 2000000, stats: { battingStyle: 'Left-hand bat' }, externalId: 'fb_yj99', source: 'manual' },
    { name: 'Quinton de Kock', sport: 'cricket', position: 'WK', team: 'Lucknow Super Giants', nationality: 'South Africa', age: 31, rating: 84, basePrice: 2000000, stats: { battingStyle: 'Left-hand bat' }, externalId: 'fb_qdk17', source: 'manual' },
    
    // All-rounders
    { name: 'Hardik Pandya', sport: 'cricket', position: 'All-rounder', team: 'Mumbai Indians', nationality: 'India', age: 30, rating: 88, basePrice: 2000000, stats: { battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium' }, externalId: 'fb_hp33', source: 'manual' },
    { name: 'Ben Stokes', sport: 'cricket', position: 'All-rounder', team: 'Chennai Super Kings', nationality: 'England', age: 32, rating: 90, basePrice: 2000000, stats: { battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm fast-medium' }, externalId: 'fb_bs55', source: 'manual' },
    { name: 'Ravindra Jadeja', sport: 'cricket', position: 'All-rounder', team: 'Chennai Super Kings', nationality: 'India', age: 35, rating: 88, basePrice: 2000000, stats: { battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm spin' }, externalId: 'fb_rj8', source: 'manual' },
    { name: 'Axar Patel', sport: 'cricket', position: 'All-rounder', team: 'Delhi Capitals', nationality: 'India', age: 30, rating: 80, basePrice: 1000000, stats: { battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm spin' }, externalId: 'fb_ap20', source: 'manual' },
    { name: 'Glenn Maxwell', sport: 'cricket', position: 'All-rounder', team: 'Royal Challengers Bangalore', nationality: 'Australia', age: 35, rating: 85, basePrice: 2000000, stats: { battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm off spin' }, externalId: 'fb_gm32', source: 'manual' },
    { name: 'Marcus Stoinis', sport: 'cricket', position: 'All-rounder', team: 'Lucknow Super Giants', nationality: 'Australia', age: 34, rating: 78, basePrice: 1000000, stats: { battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium' }, externalId: 'fb_ms10', source: 'manual' },
    { name: 'Andre Russell', sport: 'cricket', position: 'All-rounder', team: 'Kolkata Knight Riders', nationality: 'West Indies', age: 36, rating: 87, basePrice: 2000000, stats: { battingStyle: 'Right-hand bat', bowlingStyle: 'Right-arm fast-medium' }, externalId: 'fb_ar12', source: 'manual' },
    { name: 'Sunil Narine', sport: 'cricket', position: 'All-rounder', team: 'Kolkata Knight Riders', nationality: 'West Indies', age: 35, rating: 84, basePrice: 2000000, stats: { battingStyle: 'Left-hand bat', bowlingStyle: 'Right-arm off spin' }, externalId: 'fb_sn74', source: 'manual' },
    
    // Pacers
    { name: 'Jasprit Bumrah', sport: 'cricket', position: 'Pacer', team: 'Mumbai Indians', nationality: 'India', age: 30, rating: 95, basePrice: 2000000, stats: { bowlingStyle: 'Right-arm fast' }, externalId: 'fb_jb93', source: 'manual' },
    { name: 'Pat Cummins', sport: 'cricket', position: 'Pacer', team: 'Kolkata Knight Riders', nationality: 'Australia', age: 30, rating: 92, basePrice: 2000000, stats: { bowlingStyle: 'Right-arm fast' }, externalId: 'fb_pc30', source: 'manual' },
    { name: 'Mitchell Starc', sport: 'cricket', position: 'Pacer', team: 'Kolkata Knight Riders', nationality: 'Australia', age: 33, rating: 88, basePrice: 2000000, stats: { bowlingStyle: 'Left-arm fast' }, externalId: 'fb_ms56', source: 'manual' },
    { name: 'Mohammed Shami', sport: 'cricket', position: 'Pacer', team: 'Gujarat Titans', nationality: 'India', age: 33, rating: 87, basePrice: 2000000, stats: { bowlingStyle: 'Right-arm fast-medium' }, externalId: 'fb_ms11', source: 'manual' },
    { name: 'Kagiso Rabada', sport: 'cricket', position: 'Pacer', team: 'Punjab Kings', nationality: 'South Africa', age: 28, rating: 88, basePrice: 2000000, stats: { bowlingStyle: 'Right-arm fast' }, externalId: 'fb_kr25', source: 'manual' },
    { name: 'Trent Boult', sport: 'cricket', position: 'Pacer', team: 'Rajasthan Royals', nationality: 'New Zealand', age: 34, rating: 84, basePrice: 2000000, stats: { bowlingStyle: 'Left-arm fast-medium' }, externalId: 'fb_tb22', source: 'manual' },
    { name: 'Arshdeep Singh', sport: 'cricket', position: 'Pacer', team: 'Punjab Kings', nationality: 'India', age: 25, rating: 78, basePrice: 1000000, stats: { bowlingStyle: 'Left-arm fast-medium' }, externalId: 'fb_as2', source: 'manual' },
    { name: 'Avesh Khan', sport: 'cricket', position: 'Pacer', team: 'Rajasthan Royals', nationality: 'India', age: 27, rating: 72, basePrice: 1000000, stats: { bowlingStyle: 'Right-arm fast-medium' }, externalId: 'fb_ak31', source: 'manual' },
    { name: 'Shardul Thakur', sport: 'cricket', position: 'Pacer', team: 'Chennai Super Kings', nationality: 'India', age: 32, rating: 73, basePrice: 1000000, stats: { bowlingStyle: 'Right-arm fast-medium' }, externalId: 'fb_st54', source: 'manual' },
    { name: 'Harshal Patel', sport: 'cricket', position: 'Pacer', team: 'Royal Challengers Bangalore', nationality: 'India', age: 33, rating: 75, basePrice: 1000000, stats: { bowlingStyle: 'Right-arm fast-medium' }, externalId: 'fb_hp23', source: 'manual' },
    
    // Spinners
    { name: 'Rashid Khan', sport: 'cricket', position: 'Spinner', team: 'Gujarat Titans', nationality: 'Afghanistan', age: 25, rating: 93, basePrice: 2000000, stats: { bowlingStyle: 'Right-arm leg spin' }, externalId: 'fb_rk19', source: 'manual' },
    { name: 'Yuzvendra Chahal', sport: 'cricket', position: 'Spinner', team: 'Rajasthan Royals', nationality: 'India', age: 33, rating: 83, basePrice: 2000000, stats: { bowlingStyle: 'Right-arm leg spin' }, externalId: 'fb_yc3', source: 'manual' },
    { name: 'Kuldeep Yadav', sport: 'cricket', position: 'Spinner', team: 'Delhi Capitals', nationality: 'India', age: 29, rating: 80, basePrice: 1000000, stats: { bowlingStyle: 'Left-arm wrist spin' }, externalId: 'fb_ky23', source: 'manual' },
    { name: 'Varun Chakravarthy', sport: 'cricket', position: 'Spinner', team: 'Kolkata Knight Riders', nationality: 'India', age: 32, rating: 78, basePrice: 1000000, stats: { bowlingStyle: 'Right-arm mystery spin' }, externalId: 'fb_vc29', source: 'manual' },
    { name: 'Wanindu Hasaranga', sport: 'cricket', position: 'Spinner', team: 'Royal Challengers Bangalore', nationality: 'Sri Lanka', age: 26, rating: 82, basePrice: 2000000, stats: { bowlingStyle: 'Right-arm leg spin' }, externalId: 'fb_wh4', source: 'manual' },
    { name: 'Maheesh Theekshana', sport: 'cricket', position: 'Spinner', team: 'Chennai Super Kings', nationality: 'Sri Lanka', age: 24, rating: 76, basePrice: 1000000, stats: { bowlingStyle: 'Right-arm off spin' }, externalId: 'fb_mt9', source: 'manual' },
    { name: 'Piyush Chawla', sport: 'cricket', position: 'Spinner', team: 'Mumbai Indians', nationality: 'India', age: 35, rating: 68, basePrice: 200000, stats: { bowlingStyle: 'Right-arm leg spin' }, externalId: 'fb_pc42', source: 'manual' },
    { name: 'Amit Mishra', sport: 'cricket', position: 'Spinner', team: 'Delhi Capitals', nationality: 'India', age: 41, rating: 65, basePrice: 200000, stats: { bowlingStyle: 'Right-arm leg spin' }, externalId: 'fb_am26', source: 'manual' },
    
    // More batsmen
    { name: 'Ishan Kishan', sport: 'cricket', position: 'WK', team: 'Mumbai Indians', nationality: 'India', age: 25, rating: 78, basePrice: 1000000, stats: { battingStyle: 'Left-hand bat' }, externalId: 'fb_ik32', source: 'manual' },
    { name: 'Sanju Samson', sport: 'cricket', position: 'WK', team: 'Rajasthan Royals', nationality: 'India', age: 29, rating: 80, basePrice: 1000000, stats: { battingStyle: 'Right-hand bat' }, externalId: 'fb_ss8', source: 'manual' },
    { name: 'Prithvi Shaw', sport: 'cricket', position: 'Batsman', team: 'Delhi Capitals', nationality: 'India', age: 24, rating: 73, basePrice: 1000000, stats: { battingStyle: 'Right-hand bat' }, externalId: 'fb_ps100', source: 'manual' },
    { name: 'Devdutt Padikkal', sport: 'cricket', position: 'Batsman', team: 'Rajasthan Royals', nationality: 'India', age: 23, rating: 70, basePrice: 1000000, stats: { battingStyle: 'Left-hand bat' }, externalId: 'fb_dp24', source: 'manual' },
    { name: 'Rinku Singh', sport: 'cricket', position: 'Batsman', team: 'Kolkata Knight Riders', nationality: 'India', age: 26, rating: 72, basePrice: 1000000, stats: { battingStyle: 'Left-hand bat' }, externalId: 'fb_rs11', source: 'manual' },
    { name: 'Tilak Varma', sport: 'cricket', position: 'Batsman', team: 'Mumbai Indians', nationality: 'India', age: 21, rating: 75, basePrice: 1000000, stats: { battingStyle: 'Left-hand bat' }, externalId: 'fb_tv9', source: 'manual' },
    { name: 'Ruturaj Gaikwad', sport: 'cricket', position: 'Batsman', team: 'Chennai Super Kings', nationality: 'India', age: 27, rating: 79, basePrice: 1000000, stats: { battingStyle: 'Right-hand bat' }, externalId: 'fb_rg31', source: 'manual' },
    { name: 'Abhishek Sharma', sport: 'cricket', position: 'All-rounder', team: 'Sunrisers Hyderabad', nationality: 'India', age: 23, rating: 71, basePrice: 1000000, stats: { battingStyle: 'Left-hand bat', bowlingStyle: 'Left-arm spin' }, externalId: 'fb_as47', source: 'manual' },
    { name: 'Heinrich Klaasen', sport: 'cricket', position: 'WK', team: 'Sunrisers Hyderabad', nationality: 'South Africa', age: 32, rating: 82, basePrice: 2000000, stats: { battingStyle: 'Right-hand bat' }, externalId: 'fb_hk42', source: 'manual' },
    { name: 'Travis Head', sport: 'cricket', position: 'Batsman', team: 'Sunrisers Hyderabad', nationality: 'Australia', age: 30, rating: 84, basePrice: 2000000, stats: { battingStyle: 'Left-hand bat' }, externalId: 'fb_th35', source: 'manual' },
  ];
}

module.exports = { fetchIPLPlayers, getFallbackCricketPlayers };
