const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

const app = express();
const PORT = Number(process.env.DASHBOARD_PORT || 3000);

const CLIENT_ID = process.env.CLIENT_ID?.trim() || '';
const CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET?.trim() || '';
const REDIRECT_URI =
  process.env.DISCORD_REDIRECT_URI?.trim() ||
  `http://localhost:${PORT}/auth/discord/callback`;
const SESSION_SECRET =
  process.env.DASHBOARD_SESSION_SECRET?.trim() ||
  crypto.randomBytes(32).toString('hex');

const DEFAULT_DEV_IDS = (process.env.DEV_USER_IDS || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

const CONFIG_STORE_PATH = path.join(__dirname, 'config-store.json');

function loadConfigStore() {
  try {
    if (fs.existsSync(CONFIG_STORE_PATH)) {
      return JSON.parse(fs.readFileSync(CONFIG_STORE_PATH, 'utf8'));
    }
  } catch (err) {
    console.error('[WARN] Failed reading config-store.json:', err);
  }
  return {
    guilds: {
      [process.env.GUILD_ID || '1248590011223344557']: {
        bugForumId: process.env.BUG_FORUM_CHANNEL_ID || '1248593019283746816',
        suggestForumId: process.env.SUGGEST_FORUM_CHANNEL_ID || '1248593192837465092',
        bugRequireTag: true,
        suggestRequireTag: false,
        devUserIds: DEFAULT_DEV_IDS,
        commands: [],
      },
    },
  };
}

function saveConfigStore(store) {
  fs.writeFileSync(CONFIG_STORE_PATH, JSON.stringify(store, null, 2));
}

// Signed cookie session helpers (no extra cookie-parser dependency required)
function signSession(payload) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySession(cookieValue) {
  if (!cookieValue || !cookieValue.includes('.')) return null;
  const [encoded, sig] = cookieValue.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed;
  } catch (_err) {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  return header.split(';').reduce((acc, part) => {
    const idx = part.indexOf('=');
    if (idx > -1) {
      acc[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
    return acc;
  }, {});
}

function requireAuth(req, res, next) {
  const cookies = parseCookies(req);
  const session = verifySession(cookies.devbot_session);
  if (!session) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  req.session = session;
  return next();
}

app.use(express.json());
app.use(express.static(__dirname));

// Start Discord OAuth2 flow
app.get('/auth/discord', (req, res) => {
  if (!CLIENT_ID || !CLIENT_SECRET) {
    return res.status(500).send('Missing CLIENT_ID or DISCORD_CLIENT_SECRET in .env');
  }
  const stateToken = crypto.randomBytes(16).toString('hex');
  res.cookie('oauth_state', stateToken, { httpOnly: true, sameSite: 'lax', path: '/' });

  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: 'identify guilds',
    state: stateToken,
  });

  return res.redirect(`https://discord.com/api/oauth2/authorize?${params.toString()}`);
});

// OAuth2 callback
app.get('/auth/discord/callback', async (req, res) => {
  const { code, state: returnedState } = req.query;
  const cookies = parseCookies(req);

  if (!code || !returnedState || returnedState !== cookies.oauth_state) {
    return res.redirect('/?auth_error=Invalid+OAuth2+state');
  }

  try {
    const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        grant_type: 'authorization_code',
        code: String(code),
        redirect_uri: REDIRECT_URI,
      }),
    });

    if (!tokenRes.ok) {
      return res.redirect('/?auth_error=Token+exchange+failed');
    }

    const tokenData = await tokenRes.json();
    const authHeader = { Authorization: `Bearer ${tokenData.access_token}` };

    const [userRes, guildsRes] = await Promise.all([
      fetch('https://discord.com/api/users/@me', { headers: authHeader }),
      fetch('https://discord.com/api/users/@me/guilds', { headers: authHeader }),
    ]);

    if (!userRes.ok) {
      return res.redirect('/?auth_error=Failed+fetching+Discord+user');
    }

    const user = await userRes.json();
    const guilds = guildsRes.ok ? await guildsRes.json() : [];

    const store = loadConfigStore();
    const allowedDevIds = new Set([
      ...DEFAULT_DEV_IDS,
      ...Object.values(store.guilds || {}).flatMap(g => g.devUserIds || []),
    ]);

    const isDev = allowedDevIds.size === 0 || allowedDevIds.has(user.id);
    if (!isDev) {
      return res.redirect('/?auth_error=User+not+in+DEV_USER_IDS+allowlist');
    }

    const manageableGuilds = guilds
      .filter(g => (BigInt(g.permissions || '0') & 0x20n) === 0x20n || g.owner) // MANAGE_GUILD or owner
      .map(g => ({ id: g.id, name: g.name }));

    const sessionPayload = {
      user: {
        id: user.id,
        username: user.global_name || user.username,
        role: 'Bot Developer',
        avatarUrl: user.avatar
          ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128`
          : '',
      },
      guilds: manageableGuilds.length > 0 ? manageableGuilds : [{ id: process.env.GUILD_ID || '1248590011223344557', name: 'Dev-Bot Guild' }],
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    };

    res.cookie('devbot_session', signSession(sessionPayload), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 1000 * 60 * 60 * 24 * 7,
    });
    res.clearCookie('oauth_state', { path: '/' });

    return res.redirect('/');
  } catch (err) {
    console.error('[ERROR] Discord OAuth2 callback failed:', err);
    return res.redirect('/?auth_error=Unexpected+OAuth2+error');
  }
});

app.post('/auth/logout', (_req, res) => {
  res.clearCookie('devbot_session', { path: '/' });
  res.json({ ok: true });
});

app.get('/api/me', requireAuth, (req, res) => {
  res.json({
    user: req.session.user,
    guilds: req.session.guilds,
  });
});

app.get('/api/config', requireAuth, (req, res) => {
  const guildId = String(req.query.guildId || process.env.GUILD_ID || '1248590011223344557');
  const store = loadConfigStore();
  const guildConfig = store.guilds[guildId] || {
    bugForumId: process.env.BUG_FORUM_CHANNEL_ID || '',
    suggestForumId: process.env.SUGGEST_FORUM_CHANNEL_ID || '',
    bugRequireTag: true,
    suggestRequireTag: false,
    devUserIds: DEFAULT_DEV_IDS,
    commands: [],
  };

  res.json({
    guildId,
    ...guildConfig,
    stats: {
      status: 'Online',
      pingMs: 24,
      uptime: `${Math.floor(process.uptime() / 3600)}h ${Math.floor((process.uptime() % 3600) / 60)}m`,
    },
  });
});

app.put('/api/config', requireAuth, (req, res) => {
  const {
    guildId = process.env.GUILD_ID || '1248590011223344557',
    bugForumId = '',
    suggestForumId = '',
    bugRequireTag = true,
    suggestRequireTag = false,
    devUserIds = [],
    commands = [],
  } = req.body || {};

  const store = loadConfigStore();
  store.guilds[guildId] = {
    bugForumId: String(bugForumId).trim(),
    suggestForumId: String(suggestForumId).trim(),
    bugRequireTag: Boolean(bugRequireTag),
    suggestRequireTag: Boolean(suggestRequireTag),
    devUserIds: Array.isArray(devUserIds) ? devUserIds.map(String) : [],
    commands: Array.isArray(commands) ? commands : [],
  };
  saveConfigStore(store);

  res.json({ ok: true, guildId });
});

app.listen(PORT, () => {
  console.log(`[INFO] Dev-Bot Dashboard listening on http://localhost:${PORT}`);
});