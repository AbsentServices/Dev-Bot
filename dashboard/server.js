const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const crypto = require('node:crypto');
const express = require('express');
const session = require('express-session');

require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

const app = express();
const PORT = Number(process.env.DASHBOARD_PORT) || 3000;
const CONFIG_PATH = path.join(__dirname, 'config.json');

const CLIENT_ID = process.env.DISCORD_CLIENT_ID || process.env.CLIENT_ID;
const CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET;
const REDIRECT_URI =
  process.env.DISCORD_REDIRECT_URI || `http://localhost:${PORT}/auth/discord/callback`;
const SESSION_SECRET = process.env.SESSION_SECRET;
const TARGET_GUILD_ID = (process.env.GUILD_ID || '').trim();

const ALLOWED_DEV_IDS = new Set(
  (process.env.DEV_USER_IDS || '')
    .split(',')
    .map(id => id.trim())
    .filter(Boolean),
);

if (!CLIENT_ID || !CLIENT_SECRET || !SESSION_SECRET) {
  console.error(
    '[DASHBOARD] Missing DISCORD_CLIENT_ID (or CLIENT_ID), DISCORD_CLIENT_SECRET, or SESSION_SECRET.',
  );
  process.exit(1);
}

const DEFAULT_CONFIG = {
  guildId: TARGET_GUILD_ID,
  bugForumChannelId: process.env.BUG_FORUM_CHANNEL_ID || '',
  suggestForumChannelId: process.env.SUGGEST_FORUM_CHANNEL_ID || '',
  requireTag: true,
  enabledFolders: {
    public: true,
    mod: true,
    admin: true,
    dev: true,
  },
};

async function loadConfig() {
  try {
    const raw = await fsp.readFile(CONFIG_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      enabledFolders: {
        ...DEFAULT_CONFIG.enabledFolders,
        ...(parsed.enabledFolders || {}),
      },
    };
  } catch (err) {
    if (err.code === 'ENOENT') {
      await saveConfig(DEFAULT_CONFIG);
      return { ...DEFAULT_CONFIG };
    }
    throw err;
  }
}

async function saveConfig(nextConfig) {
  const tmpPath = `${CONFIG_PATH}.${process.pid}.tmp`;
  await fsp.writeFile(tmpPath, `${JSON.stringify(nextConfig, null, 2)}\n`, 'utf8');
  await fsp.rename(tmpPath, CONFIG_PATH);
}

app.set('trust proxy', 1);
app.use(express.json({ limit: '64kb' }));
app.use(
  session({
    name: 'devbot.sid',
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 1000 * 60 * 60 * 24 * 7,
    },
  }),
);

function requireAuth(req, res, next) {
  if (!req.session?.user) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  if (!req.session.user.authorized) {
    return res.status(403).json({ error: 'Forbidden: account not allowlisted' });
  }
  return next();
}

app.get('/auth/discord', (req, res) => {
  const state = crypto.randomBytes(24).toString('hex');
  req.session.oauthState = state;

  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: 'identify guilds',
    state,
  });

  res.redirect(`https://discord.com/api/oauth2/authorize?${params.toString()}`);
});

app.get('/auth/discord/callback', async (req, res) => {
  const { code, state, error } = req.query;

  if (error) {
    return res.redirect(`/?auth_error=${encodeURIComponent(String(error))}`);
  }
  if (!code || !state || state !== req.session.oauthState) {
    return res.status(400).send('Invalid or expired OAuth2 state.');
  }
  delete req.session.oauthState;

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
      return res.status(502).send('Failed to exchange OAuth2 code with Discord.');
    }

    const tokenData = await tokenRes.json();
    const authHeader = { Authorization: `Bearer ${tokenData.access_token}` };

    const [userRes, guildsRes] = await Promise.all([
      fetch('https://discord.com/api/users/@me', { headers: authHeader }),
      fetch('https://discord.com/api/users/@me/guilds', { headers: authHeader }),
    ]);

    if (!userRes.ok || !guildsRes.ok) {
      return res.status(502).send('Failed to fetch Discord profile or guilds.');
    }

    const user = await userRes.json();
    const guilds = await guildsRes.json();

    const inTargetGuild = TARGET_GUILD_ID
      ? guilds.some(g => g.id === TARGET_GUILD_ID)
      : true;
    const isAllowlisted =
      ALLOWED_DEV_IDS.size > 0 ? ALLOWED_DEV_IDS.has(user.id) : false;

    req.session.user = {
      id: user.id,
      username: user.username,
      globalName: user.global_name || user.username,
      avatar: user.avatar
        ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128`
        : null,
      authorized: inTargetGuild && isAllowlisted,
      inTargetGuild,
      guilds: guilds.map(g => ({
        id: g.id,
        name: g.name,
        icon: g.icon
          ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=64`
          : null,
      })),
    };

    return res.redirect('/');
  } catch (err) {
    console.error('[DASHBOARD] OAuth2 callback error:', err);
    return res.status(500).send('OAuth2 authentication error.');
  }
});

app.post('/auth/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('devbot.sid');
    res.json({ ok: true });
  });
});

app.get('/api/me', (req, res) => {
  if (!req.session?.user) {
    return res.status(401).json({ authenticated: false });
  }
  return res.json({ authenticated: true, user: req.session.user });
});

app.get('/api/config', requireAuth, async (req, res) => {
  const config = await loadConfig();
  res.json({
    config,
    meta: {
      devUserIdsCount: ALLOWED_DEV_IDS.size,
      targetGuildId: TARGET_GUILD_ID || null,
      botTokenPresent: Boolean(process.env.DISCORD_TOKEN),
    },
  });
});

const SNOWFLAKE_RE = /^\d{17,20}$/;

app.put('/api/config', requireAuth, async (req, res) => {
  const body = req.body || {};
  const current = await loadConfig();

  const validateSnowflake = (val, label) => {
    if (val === '' || val === undefined || val === null) return '';
    const trimmed = String(val).trim();
    if (!SNOWFLAKE_RE.test(trimmed)) {
      throw new Error(`Invalid snowflake for ${label}`);
    }
    return trimmed;
  };

  try {
    const nextConfig = {
      guildId: validateSnowflake(body.guildId ?? current.guildId, 'guildId'),
      bugForumChannelId: validateSnowflake(
        body.bugForumChannelId ?? current.bugForumChannelId,
        'bugForumChannelId',
      ),
      suggestForumChannelId: validateSnowflake(
        body.suggestForumChannelId ?? current.suggestForumChannelId,
        'suggestForumChannelId',
      ),
      requireTag:
        typeof body.requireTag === 'boolean' ? body.requireTag : current.requireTag,
      enabledFolders: {
        public: Boolean(body.enabledFolders?.public ?? current.enabledFolders.public),
        mod: Boolean(body.enabledFolders?.mod ?? current.enabledFolders.mod),
        admin: Boolean(body.enabledFolders?.admin ?? current.enabledFolders.admin),
        dev: Boolean(body.enabledFolders?.dev ?? current.enabledFolders.dev),
      },
    };

    await saveConfig(nextConfig);
    return res.json({ ok: true, config: nextConfig });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

// Serve static UI files (index.html) without exposing server.js or config.json
app.use(express.static(path.join(__dirname), { index: 'index.html' }));

app.listen(PORT, () => {
  console.log(`[DASHBOARD] Listening on http://localhost:${PORT}`);
});

module.exports = app;