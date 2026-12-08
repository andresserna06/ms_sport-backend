// Chat demo seeder (HU-GH-01): creates three users to try the chat.
//   - Hincha Chat           -> fan role + active fan profile
//   - Jugador Chat          -> player role + active player profile
//   - Hincha y Jugador Chat -> both roles and both profiles
//
// ms_security login always asks for a 2FA code sent by e-mail, so the users
// get aliases of a real mailbox: with --email-base you@gmail.com they are
// you+chat-hincha@gmail.com, you+chat-jugador@gmail.com and
// you+chat-ambos@gmail.com (Gmail delivers aliases to the same inbox).
//
// It can be run several times: existing users, roles and profiles are kept.
//
// Usage:
//   node scripts/seed-chat-demo.mjs --email-base you@gmail.com --token "<ADMIN_JWT>"
//   node scripts/seed-chat-demo.mjs --email-base you@gmail.com   (interactive admin login + 2FA)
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
const DEMO_PASSWORD = 'DemoPassword123!';

const FAN_ROLE_NAMES = ['AFICIONADO', 'FAN', 'ROLE_AFICIONADO', 'ROLE_FAN'];
const PLAYER_ROLE_NAMES = ['JUGADOR', 'PLAYER', 'ROLE_JUGADOR', 'ROLE_PLAYER'];

const DEMO_USERS = [
  { tag: 'chat-hincha', name: 'Hincha Chat', fan: true, player: false },
  { tag: 'chat-jugador', name: 'Jugador Chat', fan: false, player: true },
  { tag: 'chat-ambos', name: 'Hincha y Jugador Chat', fan: true, player: true },
];

function parseArgs() {
  const args = process.argv.slice(2);
  const options = {
    token: process.env.SECURITY_TOKEN || null,
    emailBase: null,
  };
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--token' && args[i + 1]) {
      options.token = args[i + 1].replace(/^Bearer\s+/i, '').trim();
      i += 1;
    } else if (args[i] === '--email-base' && args[i + 1]) {
      options.emailBase = args[i + 1].trim().toLowerCase();
      i += 1;
    }
  }
  return options;
}

// you@gmail.com + "chat-hincha" -> you+chat-hincha@gmail.com
function aliasOf(emailBase, tag) {
  const [local, domain] = emailBase.split('@');
  return `${local.split('+')[0]}+${tag}@${domain}`;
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
    const error = new Error(
      `ms_security ${method} ${path} -> ${response.status}: ${typeof json === 'string' ? json : JSON.stringify(json)}`,
    );
    error.status = response.status;
    throw error;
  }
  return json;
}

async function resolveAdminToken(token) {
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

const options = parseArgs();
if (
  !options.emailBase ||
  !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(options.emailBase)
) {
  console.error(
    'Falta --email-base con un correo real, por ejemplo: --email-base tucorreo@gmail.com',
  );
  process.exit(1);
}

const adminToken = await resolveAdminToken(options.token);

const [usersRaw, rolesRaw] = await Promise.all([
  securityFetch('/api/users', { token: adminToken }),
  securityFetch('/api/roles', { token: adminToken }),
]);
const usersByEmail = new Map(
  (Array.isArray(usersRaw) ? usersRaw : [])
    .filter((u) => u?.email)
    .map((u) => [String(u.email).toLowerCase(), u]),
);
const roles = Array.isArray(rolesRaw) ? rolesRaw : [];

function findRoleId(candidates) {
  const match = roles.find((r) =>
    candidates.includes(
      String(r?.name || '')
        .trim()
        .toUpperCase(),
    ),
  );
  return match?.id ?? null;
}

const fanRoleId = findRoleId(FAN_ROLE_NAMES);
const playerRoleId = findRoleId(PLAYER_ROLE_NAMES);
if (!fanRoleId || !playerRoleId) {
  console.error(
    `No se encontraron los roles necesarios en ms_security (hincha: ${fanRoleId ?? 'no existe'}, jugador: ${playerRoleId ?? 'no existe'}).`,
  );
  process.exit(1);
}

async function ensureUser(name, email) {
  const existing = usersByEmail.get(email);
  if (existing) return { id: Number(existing.id), created: false };

  const created = await securityFetch('/api/users', {
    method: 'POST',
    token: adminToken,
    body: { name, email, password: DEMO_PASSWORD },
  });
  return { id: Number(created.id), created: true };
}

// 409 means the user already had the role.
async function ensureRole(userId, roleId) {
  try {
    await securityFetch('/api/user-roles', {
      method: 'POST',
      token: adminToken,
      body: { userId, roleId },
    });
  } catch (error) {
    if (error.status !== 409) throw error;
  }
}

const db = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
});

async function ensureFan(userId) {
  await db.execute(
    'INSERT INTO `fans` (user_id, active) VALUES (?, 1) ON DUPLICATE KEY UPDATE active = 1',
    [userId],
  );
}

async function ensurePlayer(userId) {
  await db.execute(
    'INSERT INTO `players` (user_id, document, position, jersey_number, active) VALUES (?, ?, NULL, NULL, 1) ON DUPLICATE KEY UPDATE active = 1',
    [userId, `CHAT-${userId}`],
  );
}

const summary = [];
try {
  for (const demo of DEMO_USERS) {
    const email = aliasOf(options.emailBase, demo.tag);
    const { id, created } = await ensureUser(demo.name, email);

    if (demo.fan) {
      await ensureRole(id, fanRoleId);
      await ensureFan(id);
    }
    if (demo.player) {
      await ensureRole(id, playerRoleId);
      await ensurePlayer(id);
    }

    summary.push({
      usuario: demo.name,
      correo: email,
      id,
      perfiles: [demo.fan && 'Hincha', demo.player && 'Jugador']
        .filter(Boolean)
        .join(' + '),
      estado: created ? 'creado' : 'ya existía',
    });
  }
} finally {
  await db.end();
}

console.table(summary);
console.log(
  `Contraseña de los usuarios nuevos: ${DEMO_PASSWORD}. El código 2FA llega a ${options.emailBase}.`,
);
