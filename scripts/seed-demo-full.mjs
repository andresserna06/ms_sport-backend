// Full demo seeder that creates real users in ms_security (port 8181)
// and links them to players, active contracts, teams, venues, tournaments,
// IN_PROGRESS matches, and balls across 3 sports in sports_db.
//
// Usage:
//   node scripts/seed-demo-full.mjs --token "<ADMIN_JWT>"
//   node scripts/seed-demo-full.mjs   (interactive login + 2FA)
import mysql from 'mysql2/promise';
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

if (existsSync('.env')) process.loadEnvFile('.env');

if (process.env.DB_NAME !== 'sports_db') {
  console.error(
    `Refusing to run: DB_NAME is "${process.env.DB_NAME}", expected "sports_db".`,
  );
  process.exit(1);
}

const SECURITY_BASE_URL = (
  process.env.MS_SECURITY || 'http://localhost:8181'
).replace(/\/+$/, '');
const DEFAULT_USER_PASSWORD = 'DemoPassword123!';

function parseArgs() {
  const args = process.argv.slice(2);
  let token = process.env.SECURITY_TOKEN || null;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--token' && args[i + 1]) {
      token = args[i + 1].replace(/^Bearer\s+/i, '').trim();
      i += 1;
    }
  }
  return { token };
}

async function securityFetch(path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${SECURITY_BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }

  if (!response.ok) {
    throw new Error(
      `ms_security ${method} ${path} -> ${response.status}: ${typeof json === 'string' ? json : JSON.stringify(json)}`,
    );
  }
  return json;
}

async function resolveAdminToken() {
  const { token } = parseArgs();
  if (token) return token;

  const rl = createInterface({ input, output });
  try {
    const email = (await rl.question('Correo Admin (ms_security): ')).trim();
    const password = (await rl.question('Contraseña Admin: ')).trim();
    await securityFetch('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    const code = (await rl.question('Código 2FA: ')).trim();
    const auth = await securityFetch('/api/auth/verify-2fa', {
      method: 'POST',
      body: { email, code },
    });
    if (!auth?.accessToken) {
      throw new Error('No se recibió accessToken en verify-2fa');
    }
    return auth.accessToken;
  } finally {
    rl.close();
  }
}

const adminToken = await resolveAdminToken();

const [existingUsersRaw, rolesRaw] = await Promise.all([
  securityFetch('/api/users', { token: adminToken }),
  securityFetch('/api/roles', { token: adminToken }),
]);

const existingUsers = Array.isArray(existingUsersRaw) ? existingUsersRaw : [];
const roles = Array.isArray(rolesRaw) ? rolesRaw : [];
const usersByEmail = new Map(
  existingUsers
    .filter((u) => u?.email)
    .map((u) => [String(u.email).toLowerCase(), u]),
);

function findRoleId(candidates) {
  const normalized = candidates.map((c) => c.toUpperCase());
  const match = roles.find((r) =>
    normalized.includes(String(r?.name || '').toUpperCase()),
  );
  return match?.id ?? null;
}

const playerRoleId = findRoleId(['JUGADOR', 'PLAYER']);
const fanRoleId = findRoleId(['AFICIONADO', 'FAN']);

const stats = {
  securityUsers: 0,
  securityUserRoles: 0,
  sports: 0,
  teams: 0,
  teamSports: 0,
  venues: 0,
  tournaments: 0,
  tournamentVenues: 0,
  phases: 0,
  players: 0,
  contracts: 0,
  fans: 0,
  matches: 0,
  balls: 0,
};

async function ensureSecurityUser(name, email, roleId) {
  const key = email.toLowerCase();
  const existing = usersByEmail.get(key);
  if (existing) return existing.id;

  const created = await securityFetch('/api/users', {
    method: 'POST',
    token: adminToken,
    body: {
      name,
      email,
      password: DEFAULT_USER_PASSWORD,
    },
  });
  usersByEmail.set(key, created);
  stats.securityUsers += 1;

  if (roleId) {
    try {
      await securityFetch('/api/user-roles', {
        method: 'POST',
        token: adminToken,
        body: { userId: created.id, roleId },
      });
      stats.securityUserRoles += 1;
    } catch (error) {
      console.warn(
        `Aviso asignando rol ${roleId} a ${email}: ${error.message}`,
      );
    }
  }

  return created.id;
}

const db = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
});

async function insertOnce(table, counter, where, params, columns) {
  const [rows] = await db.query(
    `SELECT id FROM \`${table}\` WHERE ${where} LIMIT 1`,
    params,
  );
  if (rows.length > 0) return rows[0].id;

  const entries = Object.entries(columns);
  const [result] = await db.query(
    `INSERT INTO \`${table}\` (${entries.map(([k]) => `\`${k}\``).join(', ')}) VALUES (${entries.map(() => '?').join(', ')})`,
    entries.map(([, v]) => v),
  );
  stats[counter] += 1;
  return result.insertId;
}

const ensureSport = (name, description) =>
  insertOnce('sports', 'sports', 'name = ?', [name], {
    name,
    description,
    active: 1,
    parent_sport_id: null,
  });

const ensureTeam = (name, city, email, foundedYear) =>
  insertOnce('teams', 'teams', 'name = ?', [name], {
    name,
    city,
    contact_email: email,
    founded_year: foundedYear,
    active: 1,
  });

const ensureTeamSport = (teamId, sportId) =>
  insertOnce(
    'team_sports',
    'teamSports',
    'team_id = ? AND sport_id = ?',
    [teamId, sportId],
    { team_id: teamId, sport_id: sportId },
  );

const ensureVenue = (name, city, address, capacity) =>
  insertOnce('venues', 'venues', 'name = ? AND city = ?', [name, city], {
    name,
    city,
    address,
    capacity,
    active: 1,
    parent_venue_id: null,
  });

const ensureTournament = (name, startDate, deadline, sportId) =>
  insertOnce('tournaments', 'tournaments', 'name = ?', [name], {
    name,
    start_date: startDate,
    enrollment_deadline: deadline,
    sport_id: sportId,
    status: 'IN_PROGRESS',
    active: 1,
  });

const ensureTournamentVenue = (tournamentId, venueId) =>
  insertOnce(
    'tournament_venues',
    'tournamentVenues',
    'tournament_id = ? AND venue_id = ?',
    [tournamentId, venueId],
    { tournament_id: tournamentId, venue_id: venueId },
  );

const ensurePhase = (tournamentId, name, order) =>
  insertOnce(
    'phases',
    'phases',
    'name = ? AND tournament_id = ?',
    [name, tournamentId],
    {
      name,
      phase_order: order,
      phase_type: 'GROUP',
      tournament_id: tournamentId,
    },
  );

const ensurePlayer = async ({ name, email, document, position, jerseyNumber }) => {
  const userId = await ensureSecurityUser(name, email, playerRoleId);
  const [byUserOrDoc] = await db.query(
    'SELECT id FROM `players` WHERE user_id = ? OR document = ? LIMIT 1',
    [userId, document],
  );
  if (byUserOrDoc.length > 0) return byUserOrDoc[0].id;

  const [result] = await db.query(
    'INSERT INTO `players` (user_id, document, position, jersey_number, active) VALUES (?, ?, ?, ?, 1)',
    [userId, document, position, jerseyNumber],
  );
  stats.players += 1;
  return result.insertId;
};

const ensureContract = (playerId, teamId) =>
  insertOnce(
    'player_contracts',
    'contracts',
    'player_id = ? AND team_id = ? AND end_date IS NULL',
    [playerId, teamId],
    {
      player_id: playerId,
      team_id: teamId,
      start_date: '2026-01-01',
      end_date: null,
    },
  );

const ensureFan = async (name, email) => {
  const userId = await ensureSecurityUser(name, email, fanRoleId);
  return insertOnce('fans', 'fans', 'user_id = ?', [userId], {
    user_id: userId,
    active: 1,
  });
};

const ensureMatch = (phaseId, scheduledAt, homeTeamId, awayTeamId, venueId) =>
  insertOnce(
    'matches',
    'matches',
    'phase_id = ? AND home_team_id = ? AND away_team_id = ?',
    [phaseId, homeTeamId, awayTeamId],
    {
      scheduled_at: scheduledAt,
      status: 'IN_PROGRESS',
      home_score: 0,
      away_score: 0,
      home_team_id: homeTeamId,
      away_team_id: awayTeamId,
      venue_id: venueId,
      phase_id: phaseId,
    },
  );

const ensureBall = (matchId, serialNumber) =>
  insertOnce('balls', 'balls', 'match_id = ?', [matchId], {
    match_id: matchId,
    serial_number: serialNumber,
  });

// ---- 3 sports with real teams, players (with ms_security users), venues, matches & balls ----
const demoSports = [
  {
    sportName: 'Fútbol',
    sportDescription: 'Deporte de equipo con balón jugado con los pies',
    venue: {
      name: 'Estadio Atanasio Girardot',
      city: 'Medellín',
      address: 'Carrera 74 #48-01',
      capacity: 44826,
    },
    tournament: {
      name: 'Copa Colombia de Fútbol 2027',
      startDate: '2027-03-06',
      deadline: '2027-02-20',
    },
    matchScheduledAt: '2027-03-10 19:30:00',
    ballSerial: 'BALL-FUT-001',
    homeTeam: {
      name: 'Atlético Nacional',
      city: 'Medellín',
      email: 'contacto@atlnacional.com.co',
      foundedYear: 1947,
      players: [
        { name: 'David Ospina', email: 'david.ospina@demo-sports.co', document: '1017000101', position: 'Portero', jerseyNumber: 1 },
        { name: 'Felipe Aguirre', email: 'felipe.aguirre@demo-sports.co', document: '1017000102', position: 'Defensa', jerseyNumber: 3 },
        { name: 'William Tesillo', email: 'william.tesillo@demo-sports.co', document: '1017000103', position: 'Defensa', jerseyNumber: 16 },
        { name: 'Edwin Cardona', email: 'edwin.cardona@demo-sports.co', document: '1017000104', position: 'Mediocampista', jerseyNumber: 8 },
        { name: 'Alfredo Morelos', email: 'alfredo.morelos@demo-sports.co', document: '1017000105', position: 'Delantero', jerseyNumber: 9 },
        { name: 'Andrés Román', email: 'andres.roman@demo-sports.co', document: '1017000106', position: 'Defensa', jerseyNumber: 6 },
        { name: 'Álvaro Angulo', email: 'alvaro.angulo@demo-sports.co', document: '1017000107', position: 'Defensa', jerseyNumber: 77 },
        { name: 'Jorman Campuzano', email: 'jorman.campuzano@demo-sports.co', document: '1017000108', position: 'Mediocampista', jerseyNumber: 21 },
        { name: 'Sebastián Guzmán', email: 'sebastian.guzman@demo-sports.co', document: '1017000109', position: 'Mediocampista', jerseyNumber: 32 },
        { name: 'Marino Hinestroza', email: 'marino.hinestroza@demo-sports.co', document: '1017000110', position: 'Delantero', jerseyNumber: 18 },
        { name: 'Kevin Viveros', email: 'kevin.viveros@demo-sports.co', document: '1017000111', position: 'Delantero', jerseyNumber: 19 },
      ],
    },
    awayTeam: {
      name: 'Millonarios',
      city: 'Bogotá',
      email: 'contacto@millonarios.com.co',
      foundedYear: 1946,
      players: [
        { name: 'Álvaro Montero', email: 'alvaro.montero@demo-sports.co', document: '1017000201', position: 'Portero', jerseyNumber: 31 },
        { name: 'Andrés Llinás', email: 'andres.llinas@demo-sports.co', document: '1017000202', position: 'Defensa', jerseyNumber: 26 },
        { name: 'Danovis Banguero', email: 'danovis.banguero@demo-sports.co', document: '1017000203', position: 'Defensa', jerseyNumber: 20 },
        { name: 'Daniel Ruiz', email: 'daniel.ruiz@demo-sports.co', document: '1017000204', position: 'Mediocampista', jerseyNumber: 18 },
        { name: 'Leonardo Castro', email: 'leonardo.castro@demo-sports.co', document: '1017000205', position: 'Delantero', jerseyNumber: 23 },
        { name: 'Juan Pablo Vargas', email: 'juan.vargas@demo-sports.co', document: '1017000206', position: 'Defensa', jerseyNumber: 4 },
        { name: 'Delvin Alfonzo', email: 'delvin.alfonzo@demo-sports.co', document: '1017000207', position: 'Defensa', jerseyNumber: 22 },
        { name: 'Stiven Vega', email: 'stiven.vega@demo-sports.co', document: '1017000208', position: 'Mediocampista', jerseyNumber: 28 },
        { name: 'David Mackalister Silva', email: 'david.silva@demo-sports.co', document: '1017000209', position: 'Mediocampista', jerseyNumber: 14 },
        { name: 'Jhon Emerson Córdoba', email: 'jhon.cordoba@demo-sports.co', document: '1017000210', position: 'Delantero', jerseyNumber: 15 },
        { name: 'Santiago Giordana', email: 'santiago.giordana@demo-sports.co', document: '1017000211', position: 'Delantero', jerseyNumber: 32 },
      ],
    },
  },
  {
    sportName: 'Baloncesto',
    sportDescription: 'Deporte de equipo con balón y aro',
    venue: {
      name: 'Coliseo El Salitre',
      city: 'Bogotá',
      address: 'Calle 63 #68-45',
      capacity: 7000,
    },
    tournament: {
      name: 'Liga Nacional de Baloncesto 2027',
      startDate: '2027-04-10',
      deadline: '2027-03-25',
    },
    matchScheduledAt: '2027-04-15 20:00:00',
    ballSerial: 'BALL-BAL-001',
    homeTeam: {
      name: 'Piratas de Bogotá',
      city: 'Bogotá',
      email: 'contacto@piratasbogota.co',
      foundedYear: 2010,
      players: [
        { name: 'Romario Roque', email: 'romario.roque@demo-sports.co', document: '1020000101', position: 'Base', jerseyNumber: 4 },
        { name: 'Braian Angola', email: 'braian.angola@demo-sports.co', document: '1020000102', position: 'Escolta', jerseyNumber: 7 },
        { name: 'Michaell Jackson', email: 'michaell.jackson@demo-sports.co', document: '1020000103', position: 'Alero', jerseyNumber: 11 },
        { name: 'Tonny Trocha', email: 'tonny.trocha@demo-sports.co', document: '1020000104', position: 'Ala-Pívot', jerseyNumber: 15 },
        { name: 'Jaime Echenique', email: 'jaime.echenique@demo-sports.co', document: '1020000105', position: 'Pívot', jerseyNumber: 23 },
      ],
    },
    awayTeam: {
      name: 'Titanes de Barranquilla',
      city: 'Barranquilla',
      email: 'contacto@titanesbaq.co',
      foundedYear: 2018,
      players: [
        { name: 'Hansel Atencia', email: 'hansel.atencia@demo-sports.co', document: '1020000201', position: 'Base', jerseyNumber: 5 },
        { name: 'Soren De Luque', email: 'soren.deluque@demo-sports.co', document: '1020000202', position: 'Escolta', jerseyNumber: 9 },
        { name: 'Juan Tello', email: 'juan.tello@demo-sports.co', document: '1020000203', position: 'Alero', jerseyNumber: 12 },
        { name: 'Andrés Ibargüen', email: 'andres.ibarguen@demo-sports.co', document: '1020000204', position: 'Ala-Pívot', jerseyNumber: 21 },
        { name: 'Jonathan Rodríguez', email: 'jonathan.rodriguez@demo-sports.co', document: '1020000205', position: 'Pívot', jerseyNumber: 33 },
      ],
    },
  },
  {
    sportName: 'Voleibol',
    sportDescription: 'Deporte de equipo con red central',
    venue: {
      name: 'Coliseo Iván de Bedout',
      city: 'Medellín',
      address: 'Unidad Deportiva Atanasio Girardot',
      capacity: 6000,
    },
    tournament: {
      name: 'Campeonato Nacional de Voleibol 2027',
      startDate: '2027-05-05',
      deadline: '2027-04-20',
    },
    matchScheduledAt: '2027-05-12 18:00:00',
    ballSerial: 'BALL-VOL-001',
    homeTeam: {
      name: 'Selección Antioquia Voleibol',
      city: 'Medellín',
      email: 'contacto@antioquiavoley.co',
      foundedYear: 1995,
      players: [
        { name: 'María Alejandra Marín', email: 'maria.marin@demo-sports.co', document: '1030000101', position: 'Armadora', jerseyNumber: 1 },
        { name: 'Amanda Coneo', email: 'amanda.coneo@demo-sports.co', document: '1030000102', position: 'Punta', jerseyNumber: 3 },
        { name: 'Dayana Segovia', email: 'dayana.segovia@demo-sports.co', document: '1030000103', position: 'Opuesta', jerseyNumber: 5 },
        { name: 'Melissa Rangel', email: 'melissa.rangel@demo-sports.co', document: '1030000104', position: 'Central', jerseyNumber: 8 },
        { name: 'Valerín Carabalí', email: 'valerin.carabali@demo-sports.co', document: '1030000105', position: 'Central', jerseyNumber: 12 },
        { name: 'Camila Gómez', email: 'camila.gomez@demo-sports.co', document: '1030000106', position: 'Líbero', jerseyNumber: 14 },
      ],
    },
    awayTeam: {
      name: 'Liga del Valle Voleibol',
      city: 'Cali',
      email: 'contacto@vallevoley.co',
      foundedYear: 1992,
      players: [
        { name: 'Angie Velásquez', email: 'angie.velasquez@demo-sports.co', document: '1030000201', position: 'Armadora', jerseyNumber: 2 },
        { name: 'Ana Karina Olaya', email: 'ana.olaya@demo-sports.co', document: '1030000202', position: 'Punta', jerseyNumber: 6 },
        { name: 'Margarita Martínez', email: 'margarita.martinez@demo-sports.co', document: '1030000203', position: 'Opuesta', jerseyNumber: 10 },
        { name: 'Yeisy Soto', email: 'yeisy.soto@demo-sports.co', document: '1030000204', position: 'Central', jerseyNumber: 15 },
        { name: 'Darlevis Mosquera', email: 'darlevis.mosquera@demo-sports.co', document: '1030000205', position: 'Central', jerseyNumber: 17 },
        { name: 'Juliana Toro', email: 'juliana.toro@demo-sports.co', document: '1030000206', position: 'Líbero', jerseyNumber: 19 },
      ],
    },
  },
];

const seededMatches = [];

for (const block of demoSports) {
  const sportId = await ensureSport(block.sportName, block.sportDescription);
  const venueId = await ensureVenue(
    block.venue.name,
    block.venue.city,
    block.venue.address,
    block.venue.capacity,
  );
  const tournamentId = await ensureTournament(
    block.tournament.name,
    block.tournament.startDate,
    block.tournament.deadline,
    sportId,
  );
  await ensureTournamentVenue(tournamentId, venueId);
  const phaseId = await ensurePhase(tournamentId, 'Fase de grupos', 1);

  const homeTeamId = await ensureTeam(
    block.homeTeam.name,
    block.homeTeam.city,
    block.homeTeam.email,
    block.homeTeam.foundedYear,
  );
  const awayTeamId = await ensureTeam(
    block.awayTeam.name,
    block.awayTeam.city,
    block.awayTeam.email,
    block.awayTeam.foundedYear,
  );

  await ensureTeamSport(homeTeamId, sportId);
  await ensureTeamSport(awayTeamId, sportId);

  for (const p of block.homeTeam.players) {
    const playerId = await ensurePlayer(p);
    await ensureContract(playerId, homeTeamId);
  }
  for (const p of block.awayTeam.players) {
    const playerId = await ensurePlayer(p);
    await ensureContract(playerId, awayTeamId);
  }

  const matchId = await ensureMatch(
    phaseId,
    block.matchScheduledAt,
    homeTeamId,
    awayTeamId,
    venueId,
  );
  await ensureBall(matchId, block.ballSerial);

  seededMatches.push({
    sport: block.sportName,
    matchId,
    teams: `${block.homeTeam.name} vs ${block.awayTeam.name}`,
    ball: block.ballSerial,
  });
}

// ---- Complete 11-player rosters for the remaining football teams ----
const footballSportId = await ensureSport(
  'Fútbol',
  'Deporte de equipo con balón jugado con los pies',
);

const extraFootballTeams = [
  {
    name: 'Once Caldas',
    city: 'Manizales',
    email: 'contacto@oncecaldas.com.co',
    foundedYear: 1961,
    players: [
      { name: 'James Aguirre', email: 'james.aguirre@demo-sports.co', document: '1017000301', position: 'Portero', jerseyNumber: 12 },
      { name: 'Juan David Cuesta', email: 'juan.cuesta@demo-sports.co', document: '1017000302', position: 'Defensa', jerseyNumber: 22 },
      { name: 'Sergio Palacios', email: 'sergio.palacios@demo-sports.co', document: '1017000303', position: 'Defensa', jerseyNumber: 3 },
      { name: 'Jorge Cardona', email: 'jorge.cardona@demo-sports.co', document: '1017000304', position: 'Defensa', jerseyNumber: 18 },
      { name: 'Juan Pablo Patiño', email: 'juan.patino@demo-sports.co', document: '1017000305', position: 'Defensa', jerseyNumber: 23 },
      { name: 'Mateo García', email: 'mateo.garcia@demo-sports.co', document: '1017000306', position: 'Mediocampista', jerseyNumber: 19 },
      { name: 'Iván Rojas', email: 'ivan.rojas@demo-sports.co', document: '1017000307', position: 'Mediocampista', jerseyNumber: 5 },
      { name: 'Alejandro García', email: 'alejandro.garcia@demo-sports.co', document: '1017000308', position: 'Mediocampista', jerseyNumber: 20 },
      { name: 'Lucas Ríos', email: 'lucas.rios@demo-sports.co', document: '1017000309', position: 'Mediocampista', jerseyNumber: 10 },
      { name: 'Michael Barrios', email: 'michael.barrios@demo-sports.co', document: '1017000310', position: 'Delantero', jerseyNumber: 7 },
      { name: 'Dayro Moreno', email: 'dayro.moreno@demo-sports.co', document: '1017000311', position: 'Delantero', jerseyNumber: 17 },
    ],
  },
  {
    name: 'América de Cali',
    city: 'Cali',
    email: 'contacto@americadecali.co',
    foundedYear: 1927,
    players: [
      { name: 'Jorge Soto', email: 'jorge.soto@demo-sports.co', document: '1017000401', position: 'Portero', jerseyNumber: 12 },
      { name: 'Yerson Candelo', email: 'yerson.candelo@demo-sports.co', document: '1017000402', position: 'Defensa', jerseyNumber: 92 },
      { name: 'Daniel Bocanegra', email: 'daniel.bocanegra@demo-sports.co', document: '1017000403', position: 'Defensa', jerseyNumber: 2 },
      { name: 'Andrés Mosquera Guardia', email: 'andres.mosquera@demo-sports.co', document: '1017000404', position: 'Defensa', jerseyNumber: 24 },
      { name: 'Edwin Velasco', email: 'edwin.velasco@demo-sports.co', document: '1017000405', position: 'Defensa', jerseyNumber: 21 },
      { name: 'Éder Álvarez Balanta', email: 'eder.balanta@demo-sports.co', document: '1017000406', position: 'Mediocampista', jerseyNumber: 28 },
      { name: 'Franco Leys', email: 'franco.leys@demo-sports.co', document: '1017000407', position: 'Mediocampista', jerseyNumber: 19 },
      { name: 'Harold Rivera', email: 'harold.rivera@demo-sports.co', document: '1017000408', position: 'Mediocampista', jerseyNumber: 25 },
      { name: 'Cristian Barrios', email: 'cristian.barrios@demo-sports.co', document: '1017000409', position: 'Delantero', jerseyNumber: 7 },
      { name: 'Duván Vergara', email: 'duvan.vergara@demo-sports.co', document: '1017000410', position: 'Delantero', jerseyNumber: 11 },
      { name: 'Rodrigo Holgado', email: 'rodrigo.holgado@demo-sports.co', document: '1017000411', position: 'Delantero', jerseyNumber: 9 },
    ],
  },
  {
    name: 'Deportivo Cali',
    city: 'Cali',
    email: 'contacto@deportivocali.co',
    foundedYear: 1912,
    players: [
      { name: 'Alejandro Rodríguez', email: 'alejandro.rodriguez@demo-sports.co', document: '1017000501', position: 'Portero', jerseyNumber: 1 },
      { name: 'Jonathan Marulanda', email: 'jonathan.marulanda@demo-sports.co', document: '1017000502', position: 'Defensa', jerseyNumber: 2 },
      { name: 'José Caldera', email: 'jose.caldera@demo-sports.co', document: '1017000503', position: 'Defensa', jerseyNumber: 4 },
      { name: 'Francisco Meza', email: 'francisco.meza@demo-sports.co', document: '1017000504', position: 'Defensa', jerseyNumber: 16 },
      { name: 'Yulián Gómez', email: 'yulian.gomez@demo-sports.co', document: '1017000505', position: 'Defensa', jerseyNumber: 15 },
      { name: 'Alexander Mejía', email: 'alexander.mejia@demo-sports.co', document: '1017000506', position: 'Mediocampista', jerseyNumber: 13 },
      { name: 'Rafael Bustamante', email: 'rafael.bustamante@demo-sports.co', document: '1017000507', position: 'Mediocampista', jerseyNumber: 5 },
      { name: 'Jarlan Barrera', email: 'jarlan.barrera@demo-sports.co', document: '1017000508', position: 'Mediocampista', jerseyNumber: 7 },
      { name: 'Javier Reina', email: 'javier.reina@demo-sports.co', document: '1017000509', position: 'Mediocampista', jerseyNumber: 10 },
      { name: 'Anderson Plata', email: 'anderson.plata@demo-sports.co', document: '1017000510', position: 'Delantero', jerseyNumber: 11 },
      { name: 'Fredy Montero', email: 'fredy.montero@demo-sports.co', document: '1017000511', position: 'Delantero', jerseyNumber: 17 },
    ],
  },
  {
    name: 'Junior de Barranquilla',
    city: 'Barranquilla',
    email: 'contacto@juniorfc.co',
    foundedYear: 1924,
    players: [
      { name: 'Santiago Mele', email: 'santiago.mele@demo-sports.co', document: '1017000601', position: 'Portero', jerseyNumber: 77 },
      { name: 'Walmer Pacheco', email: 'walmer.pacheco@demo-sports.co', document: '1017000602', position: 'Defensa', jerseyNumber: 21 },
      { name: 'Emanuel Olivera', email: 'emanuel.olivera@demo-sports.co', document: '1017000603', position: 'Defensa', jerseyNumber: 18 },
      { name: 'Jermein Peña', email: 'jermein.pena@demo-sports.co', document: '1017000604', position: 'Defensa', jerseyNumber: 28 },
      { name: 'Gabriel Fuentes', email: 'gabriel.fuentes@demo-sports.co', document: '1017000605', position: 'Defensa', jerseyNumber: 12 },
      { name: 'Didier Moreno', email: 'didier.moreno@demo-sports.co', document: '1017000606', position: 'Mediocampista', jerseyNumber: 6 },
      { name: 'Víctor Cantillo', email: 'victor.cantillo@demo-sports.co', document: '1017000607', position: 'Mediocampista', jerseyNumber: 24 },
      { name: 'Yimmi Chará', email: 'yimmi.chara@demo-sports.co', document: '1017000608', position: 'Mediocampista', jerseyNumber: 8 },
      { name: 'José Enamorado', email: 'jose.enamorado@demo-sports.co', document: '1017000609', position: 'Delantero', jerseyNumber: 99 },
      { name: 'Deiber Caicedo', email: 'deiber.caicedo@demo-sports.co', document: '1017000610', position: 'Delantero', jerseyNumber: 20 },
      { name: 'Carlos Bacca', email: 'carlos.bacca@demo-sports.co', document: '1017000611', position: 'Delantero', jerseyNumber: 70 },
    ],
  },
  {
    name: 'Independiente Santa Fe',
    city: 'Bogotá',
    email: 'contacto@independientesantafe.co',
    foundedYear: 1941,
    players: [
      { name: 'Andrés Mosquera Marmolejo', email: 'marmolejo@demo-sports.co', document: '1017000701', position: 'Portero', jerseyNumber: 1 },
      { name: 'Elvis Perlaza', email: 'elvis.perlaza@demo-sports.co', document: '1017000702', position: 'Defensa', jerseyNumber: 22 },
      { name: 'Marcelo Ortiz', email: 'marcelo.ortiz@demo-sports.co', document: '1017000703', position: 'Defensa', jerseyNumber: 19 },
      { name: 'Julián Millán', email: 'julian.millan@demo-sports.co', document: '1017000704', position: 'Defensa', jerseyNumber: 29 },
      { name: 'Dairon Mosquera', email: 'dairon.mosquera@demo-sports.co', document: '1017000705', position: 'Defensa', jerseyNumber: 25 },
      { name: 'Daniel Torres', email: 'daniel.torres@demo-sports.co', document: '1017000706', position: 'Mediocampista', jerseyNumber: 16 },
      { name: 'Jhojan Torres', email: 'jhojan.torres@demo-sports.co', document: '1017000707', position: 'Mediocampista', jerseyNumber: 20 },
      { name: 'Juan Pablo Zuluaga', email: 'juan.zuluaga@demo-sports.co', document: '1017000708', position: 'Mediocampista', jerseyNumber: 6 },
      { name: 'Ómar Albornoz', email: 'omar.albornoz@demo-sports.co', document: '1017000709', position: 'Delantero', jerseyNumber: 27 },
      { name: 'Harold Santiago Mosquera', email: 'santiago.mosquera@demo-sports.co', document: '1017000710', position: 'Delantero', jerseyNumber: 23 },
      { name: 'Hugo Rodallega', email: 'hugo.rodallega@demo-sports.co', document: '1017000711', position: 'Delantero', jerseyNumber: 11 },
    ],
  },
];

for (const teamInfo of extraFootballTeams) {
  const teamId = await ensureTeam(
    teamInfo.name,
    teamInfo.city,
    teamInfo.email,
    teamInfo.foundedYear,
  );
  await ensureTeamSport(teamId, footballSportId);
  for (const p of teamInfo.players) {
    const playerId = await ensurePlayer(p);
    await ensureContract(playerId, teamId);
  }
}

await ensureFan('Mateo Hincha Demo', 'mateo.hincha@demo-sports.co');
await ensureFan('Sofía Aficionada Demo', 'sofia.aficionada@demo-sports.co');

console.log('Seed completo finalizado. Nuevos registros:', JSON.stringify(stats));
console.log('Partidos IN_PROGRESS listos para la pizarra:');
console.table(seededMatches);

await db.end();
