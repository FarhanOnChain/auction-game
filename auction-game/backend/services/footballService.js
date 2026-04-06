const axios = require('axios');

const FOOTBALL_API_KEY = process.env.FOOTBALL_API_KEY;
const MAX_RETRIES = 3;
const UCL_LEAGUE_ID = 2; // UEFA Champions League
const CURRENT_SEASON = 2024;

function normalizePosition(pos) {
  if (!pos) return null;
  const p = pos.toLowerCase();
  if (p.includes('goalkeeper') || p === 'g') return 'GK';
  if (p.includes('defend') || p === 'd' || p.includes('back')) return 'Defender';
  if (p.includes('midfield') || p === 'm') return 'Midfielder';
  if (p.includes('forward') || p.includes('attack') || p.includes('winger') || p === 'f' || p.includes('striker')) return 'Forward';
  return null;
}

function assignBasePrice(rating) {
  if (rating >= 87) return 10000000;   // 10M
  if (rating >= 78) return 5000000;    // 5M
  return 1000000;                       // 1M
}

async function fetchWithRetry(url, headers, retries = MAX_RETRIES) {
  for (let i = 0; i < retries; i++) {
    try {
      const response = await axios.get(url, { headers, timeout: 15000 });
      return response.data;
    } catch (err) {
      console.error(`[Football API] Attempt ${i+1} failed for ${url}: ${err.message}`);
      if (i === retries - 1) throw err;
      await new Promise(r => setTimeout(r, 1000 * (i + 1)));
    }
  }
}

async function fetchUCLTeams() {
  const headers = {
    'x-apisports-key': FOOTBALL_API_KEY,
    'x-rapidapi-host': 'v3.football.api-sports.io'
  };

  const data = await fetchWithRetry(
    `https://v3.football.api-sports.io/teams?league=${UCL_LEAGUE_ID}&season=${CURRENT_SEASON}`,
    headers
  );

  return data?.response || [];
}

async function fetchUCLPlayers() {
  console.log('[Football] Starting UCL player fetch...');
  const players = [];

  const headers = {
    'x-apisports-key': FOOTBALL_API_KEY,
    'x-rapidapi-host': 'v3.football.api-sports.io'
  };

  try {
    // Fetch top UCL teams
    let teams = [];
    try {
      teams = await fetchUCLTeams();
      console.log(`[Football] Found ${teams.length} UCL teams`);
    } catch (err) {
      console.error('[Football] Could not fetch UCL teams:', err.message);
    }

    // Take top 16 teams
    const teamSubset = teams.slice(0, 16);

    for (const teamData of teamSubset) {
      const teamId = teamData.team?.id;
      const teamName = teamData.team?.name;
      if (!teamId) continue;

      try {
        let page = 1;
        while (true) {
          const data = await fetchWithRetry(
            `https://v3.football.api-sports.io/players?team=${teamId}&season=${CURRENT_SEASON}&page=${page}`,
            headers
          );

          const results = data?.response || [];
          if (results.length === 0) break;

          for (const entry of results) {
            const p = entry.player;
            const stats = entry.statistics?.[0] || {};
            
            // Skip non-standard players
            if (!p?.id || !p?.name) continue;
            
            const pos = normalizePosition(p.position);
            if (!pos) continue;

            // Estimate rating from stats
            const games = stats.games?.appearences || 0;
            const rating = parseFloat(stats.games?.rating) || 0;
            const normalizedRating = rating > 0 ? Math.min(rating * 10, 99) : 65;

            players.push({
              name: p.name,
              sport: 'football',
              position: pos,
              team: teamName,
              nationality: p.nationality || '',
              age: p.age || null,
              rating: Math.round(normalizedRating),
              basePrice: assignBasePrice(normalizedRating),
              stats: {
                appearances: games,
                goals: stats.goals?.total || 0,
                assists: stats.goals?.assists || 0,
                rating: stats.games?.rating || '0',
                position: p.position
              },
              imageUrl: p.photo || '',
              externalId: String(p.id),
              source: 'api'
            });
          }

          if (results.length < 20) break; // Last page
          page++;
          if (page > 3) break; // Max 3 pages per team
          await new Promise(r => setTimeout(r, 300));
        }
        console.log(`[Football] Fetched players from ${teamName}`);
        await new Promise(r => setTimeout(r, 500));
      } catch (err) {
        console.error(`[Football] Failed to fetch ${teamName}: ${err.message}`);
      }
    }
  } catch (err) {
    console.error('[Football] Major error:', err.message);
  }

  if (players.length === 0) {
    console.log('[Football] Using fallback player data...');
    return getFallbackFootballPlayers();
  }

  console.log(`[Football] Total fetched: ${players.length} players`);
  return players;
}

function getFallbackFootballPlayers() {
  return [
    // Goalkeepers
    { name: 'Thibaut Courtois', sport: 'football', position: 'GK', team: 'Real Madrid', nationality: 'Belgium', age: 32, rating: 91, basePrice: 10000000, stats: { goals: 0, assists: 0 }, externalId: 'ff_tc1', source: 'manual' },
    { name: 'Alisson Becker', sport: 'football', position: 'GK', team: 'Liverpool', nationality: 'Brazil', age: 31, rating: 90, basePrice: 10000000, stats: { goals: 0, assists: 0 }, externalId: 'ff_ab13', source: 'manual' },
    { name: 'Manuel Neuer', sport: 'football', position: 'GK', team: 'Bayern Munich', nationality: 'Germany', age: 38, rating: 88, basePrice: 10000000, stats: { goals: 0, assists: 0 }, externalId: 'ff_mn1', source: 'manual' },
    { name: 'Ederson', sport: 'football', position: 'GK', team: 'Manchester City', nationality: 'Brazil', age: 30, rating: 89, basePrice: 10000000, stats: { goals: 0, assists: 0 }, externalId: 'ff_ed31', source: 'manual' },
    { name: 'Marc-André ter Stegen', sport: 'football', position: 'GK', team: 'Barcelona', nationality: 'Germany', age: 32, rating: 88, basePrice: 10000000, stats: { goals: 0, assists: 0 }, externalId: 'ff_mts1', source: 'manual' },
    { name: 'Mike Maignan', sport: 'football', position: 'GK', team: 'AC Milan', nationality: 'France', age: 28, rating: 86, basePrice: 10000000, stats: { goals: 0, assists: 0 }, externalId: 'ff_mm16', source: 'manual' },
    { name: 'André Onana', sport: 'football', position: 'GK', team: 'Manchester United', nationality: 'Cameroon', age: 28, rating: 84, basePrice: 5000000, stats: { goals: 0, assists: 0 }, externalId: 'ff_ao24', source: 'manual' },
    { name: 'Gianluigi Donnarumma', sport: 'football', position: 'GK', team: 'PSG', nationality: 'Italy', age: 25, rating: 87, basePrice: 10000000, stats: { goals: 0, assists: 0 }, externalId: 'ff_gd99', source: 'manual' },

    // Defenders
    { name: 'Virgil van Dijk', sport: 'football', position: 'Defender', team: 'Liverpool', nationality: 'Netherlands', age: 32, rating: 90, basePrice: 10000000, stats: { goals: 3, assists: 1 }, externalId: 'ff_vvd4', source: 'manual' },
    { name: 'Rúben Dias', sport: 'football', position: 'Defender', team: 'Manchester City', nationality: 'Portugal', age: 27, rating: 89, basePrice: 10000000, stats: { goals: 2, assists: 1 }, externalId: 'ff_rd3', source: 'manual' },
    { name: 'Antonio Rüdiger', sport: 'football', position: 'Defender', team: 'Real Madrid', nationality: 'Germany', age: 31, rating: 86, basePrice: 10000000, stats: { goals: 3, assists: 0 }, externalId: 'ff_ar22', source: 'manual' },
    { name: 'William Saliba', sport: 'football', position: 'Defender', team: 'Arsenal', nationality: 'France', age: 23, rating: 86, basePrice: 10000000, stats: { goals: 2, assists: 1 }, externalId: 'ff_ws12', source: 'manual' },
    { name: 'Trent Alexander-Arnold', sport: 'football', position: 'Defender', team: 'Liverpool', nationality: 'England', age: 26, rating: 88, basePrice: 10000000, stats: { goals: 2, assists: 9 }, externalId: 'ff_taa66', source: 'manual' },
    { name: 'Achraf Hakimi', sport: 'football', position: 'Defender', team: 'PSG', nationality: 'Morocco', age: 26, rating: 87, basePrice: 10000000, stats: { goals: 4, assists: 7 }, externalId: 'ff_ah2', source: 'manual' },
    { name: 'Theo Hernández', sport: 'football', position: 'Defender', team: 'AC Milan', nationality: 'France', age: 26, rating: 85, basePrice: 10000000, stats: { goals: 5, assists: 5 }, externalId: 'ff_th19', source: 'manual' },
    { name: 'Joshua Kimmich', sport: 'football', position: 'Defender', team: 'Bayern Munich', nationality: 'Germany', age: 29, rating: 88, basePrice: 10000000, stats: { goals: 3, assists: 8 }, externalId: 'ff_jk6', source: 'manual' },
    { name: 'Dani Carvajal', sport: 'football', position: 'Defender', team: 'Real Madrid', nationality: 'Spain', age: 32, rating: 85, basePrice: 10000000, stats: { goals: 3, assists: 4 }, externalId: 'ff_dc2', source: 'manual' },
    { name: 'João Cancelo', sport: 'football', position: 'Defender', team: 'Barcelona', nationality: 'Portugal', age: 30, rating: 84, basePrice: 5000000, stats: { goals: 2, assists: 6 }, externalId: 'ff_jc27', source: 'manual' },
    { name: 'Dayot Upamecano', sport: 'football', position: 'Defender', team: 'Bayern Munich', nationality: 'France', age: 25, rating: 83, basePrice: 5000000, stats: { goals: 1, assists: 0 }, externalId: 'ff_du5', source: 'manual' },
    { name: 'Kyle Walker', sport: 'football', position: 'Defender', team: 'Manchester City', nationality: 'England', age: 34, rating: 82, basePrice: 5000000, stats: { goals: 1, assists: 3 }, externalId: 'ff_kw2', source: 'manual' },
    { name: 'Ben White', sport: 'football', position: 'Defender', team: 'Arsenal', nationality: 'England', age: 26, rating: 81, basePrice: 5000000, stats: { goals: 1, assists: 4 }, externalId: 'ff_bw4', source: 'manual' },
    { name: 'Jules Koundé', sport: 'football', position: 'Defender', team: 'Barcelona', nationality: 'France', age: 25, rating: 84, basePrice: 5000000, stats: { goals: 2, assists: 3 }, externalId: 'ff_jk23', source: 'manual' },

    // Midfielders
    { name: 'Kevin De Bruyne', sport: 'football', position: 'Midfielder', team: 'Manchester City', nationality: 'Belgium', age: 33, rating: 92, basePrice: 10000000, stats: { goals: 7, assists: 16 }, externalId: 'ff_kdb17', source: 'manual' },
    { name: 'Luka Modrić', sport: 'football', position: 'Midfielder', team: 'Real Madrid', nationality: 'Croatia', age: 39, rating: 88, basePrice: 10000000, stats: { goals: 4, assists: 8 }, externalId: 'ff_lm10', source: 'manual' },
    { name: 'Jude Bellingham', sport: 'football', position: 'Midfielder', team: 'Real Madrid', nationality: 'England', age: 21, rating: 90, basePrice: 10000000, stats: { goals: 23, assists: 13 }, externalId: 'ff_jb5', source: 'manual' },
    { name: 'Rodri', sport: 'football', position: 'Midfielder', team: 'Manchester City', nationality: 'Spain', age: 28, rating: 91, basePrice: 10000000, stats: { goals: 8, assists: 5 }, externalId: 'ff_r16', source: 'manual' },
    { name: 'Pedri', sport: 'football', position: 'Midfielder', team: 'Barcelona', nationality: 'Spain', age: 22, rating: 88, basePrice: 10000000, stats: { goals: 8, assists: 9 }, externalId: 'ff_p8', source: 'manual' },
    { name: 'Gavi', sport: 'football', position: 'Midfielder', team: 'Barcelona', nationality: 'Spain', age: 20, rating: 86, basePrice: 10000000, stats: { goals: 5, assists: 7 }, externalId: 'ff_g6', source: 'manual' },
    { name: 'Toni Kroos', sport: 'football', position: 'Midfielder', team: 'Real Madrid', nationality: 'Germany', age: 34, rating: 88, basePrice: 10000000, stats: { goals: 3, assists: 12 }, externalId: 'ff_tk8', source: 'manual' },
    { name: 'Declan Rice', sport: 'football', position: 'Midfielder', team: 'Arsenal', nationality: 'England', age: 25, rating: 86, basePrice: 10000000, stats: { goals: 7, assists: 8 }, externalId: 'ff_dr41', source: 'manual' },
    { name: 'Leandro Trossard', sport: 'football', position: 'Midfielder', team: 'Arsenal', nationality: 'Belgium', age: 29, rating: 82, basePrice: 5000000, stats: { goals: 12, assists: 5 }, externalId: 'ff_lt19', source: 'manual' },
    { name: 'Lionel Messi', sport: 'football', position: 'Midfielder', team: 'Inter Miami', nationality: 'Argentina', age: 37, rating: 91, basePrice: 10000000, stats: { goals: 11, assists: 16 }, externalId: 'ff_lm10x', source: 'manual' },
    { name: 'Martin Ødegaard', sport: 'football', position: 'Midfielder', team: 'Arsenal', nationality: 'Norway', age: 25, rating: 87, basePrice: 10000000, stats: { goals: 15, assists: 11 }, externalId: 'ff_mo8', source: 'manual' },
    { name: 'Phil Foden', sport: 'football', position: 'Midfielder', team: 'Manchester City', nationality: 'England', age: 24, rating: 89, basePrice: 10000000, stats: { goals: 19, assists: 8 }, externalId: 'ff_pf47', source: 'manual' },
    { name: 'Federico Valverde', sport: 'football', position: 'Midfielder', team: 'Real Madrid', nationality: 'Uruguay', age: 26, rating: 86, basePrice: 10000000, stats: { goals: 7, assists: 9 }, externalId: 'ff_fv15', source: 'manual' },
    { name: 'Bernardo Silva', sport: 'football', position: 'Midfielder', team: 'Manchester City', nationality: 'Portugal', age: 30, rating: 87, basePrice: 10000000, stats: { goals: 7, assists: 12 }, externalId: 'ff_bs20', source: 'manual' },
    { name: 'Ilkay Gündoğan', sport: 'football', position: 'Midfielder', team: 'Barcelona', nationality: 'Germany', age: 33, rating: 84, basePrice: 5000000, stats: { goals: 8, assists: 6 }, externalId: 'ff_ig8', source: 'manual' },

    // Forwards
    { name: 'Erling Haaland', sport: 'football', position: 'Forward', team: 'Manchester City', nationality: 'Norway', age: 24, rating: 94, basePrice: 10000000, stats: { goals: 36, assists: 8 }, externalId: 'ff_eh9', source: 'manual' },
    { name: 'Kylian Mbappé', sport: 'football', position: 'Forward', team: 'Real Madrid', nationality: 'France', age: 26, rating: 93, basePrice: 10000000, stats: { goals: 29, assists: 7 }, externalId: 'ff_km7', source: 'manual' },
    { name: 'Vinicius Jr.', sport: 'football', position: 'Forward', team: 'Real Madrid', nationality: 'Brazil', age: 24, rating: 91, basePrice: 10000000, stats: { goals: 24, assists: 11 }, externalId: 'ff_vj7', source: 'manual' },
    { name: 'Mohamed Salah', sport: 'football', position: 'Forward', team: 'Liverpool', nationality: 'Egypt', age: 32, rating: 90, basePrice: 10000000, stats: { goals: 29, assists: 13 }, externalId: 'ff_ms11x', source: 'manual' },
    { name: 'Robert Lewandowski', sport: 'football', position: 'Forward', team: 'Barcelona', nationality: 'Poland', age: 36, rating: 89, basePrice: 10000000, stats: { goals: 26, assists: 8 }, externalId: 'ff_rl9', source: 'manual' },
    { name: 'Harry Kane', sport: 'football', position: 'Forward', team: 'Bayern Munich', nationality: 'England', age: 31, rating: 90, basePrice: 10000000, stats: { goals: 36, assists: 8 }, externalId: 'ff_hk9', source: 'manual' },
    { name: 'Lamine Yamal', sport: 'football', position: 'Forward', team: 'Barcelona', nationality: 'Spain', age: 17, rating: 86, basePrice: 10000000, stats: { goals: 9, assists: 10 }, externalId: 'ff_ly19', source: 'manual' },
    { name: 'Bukayo Saka', sport: 'football', position: 'Forward', team: 'Arsenal', nationality: 'England', age: 22, rating: 87, basePrice: 10000000, stats: { goals: 20, assists: 14 }, externalId: 'ff_bs7', source: 'manual' },
    { name: 'Leroy Sané', sport: 'football', position: 'Forward', team: 'Bayern Munich', nationality: 'Germany', age: 28, rating: 84, basePrice: 5000000, stats: { goals: 12, assists: 9 }, externalId: 'ff_ls10', source: 'manual' },
    { name: 'Marcus Rashford', sport: 'football', position: 'Forward', team: 'Manchester United', nationality: 'England', age: 26, rating: 82, basePrice: 5000000, stats: { goals: 8, assists: 5 }, externalId: 'ff_mr10', source: 'manual' },
    { name: 'Ousmane Dembélé', sport: 'football', position: 'Forward', team: 'PSG', nationality: 'France', age: 27, rating: 84, basePrice: 5000000, stats: { goals: 10, assists: 15 }, externalId: 'ff_od10', source: 'manual' },
    { name: 'Ferran Torres', sport: 'football', position: 'Forward', team: 'Barcelona', nationality: 'Spain', age: 24, rating: 79, basePrice: 5000000, stats: { goals: 12, assists: 5 }, externalId: 'ff_ft7', source: 'manual' },
    { name: 'Olivier Giroud', sport: 'football', position: 'Forward', team: 'AC Milan', nationality: 'France', age: 37, rating: 77, basePrice: 1000000, stats: { goals: 9, assists: 3 }, externalId: 'ff_og9', source: 'manual' },
    { name: 'Serhou Guirassy', sport: 'football', position: 'Forward', team: 'Borussia Dortmund', nationality: 'Guinea', age: 28, rating: 81, basePrice: 5000000, stats: { goals: 28, assists: 5 }, externalId: 'ff_sg9', source: 'manual' },
    { name: 'Donyell Malen', sport: 'football', position: 'Forward', team: 'Borussia Dortmund', nationality: 'Netherlands', age: 25, rating: 79, basePrice: 5000000, stats: { goals: 10, assists: 7 }, externalId: 'ff_dm21', source: 'manual' },
  ];
}

module.exports = { fetchUCLPlayers, getFallbackFootballPlayers };
