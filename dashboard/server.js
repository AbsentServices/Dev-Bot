const path = require('node:path');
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
  process.env.DISCORD_REDIRECT_URI || `http://127.0.0.1:${PORT}/auth/discord/callback`;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TARGET_GUILD_ID = (process.env.GUILD_ID || '').trim();

const IS_PROD = process.env.NODE_ENV === 'production';
const DEV_BYPASS_ENABLED = !IS_PROD && process.env.DASHBOARD_DEV_BYPASS === '1';
const ADMIN_PERMISSION = 1n << 3n; // Administrator (0x8)
const SNOWFLAKE_RE = /^\d{17,20}$/;
const FORUM_CHANNEL_TYPE = 15; // GuildForum

if (!DEV_BYPASS_ENABLED && (!CLIENT_ID || !CLIENT_SECRET)) {
  console.error(
    '[DASHBOARD] Missing DISCORD_CLIENT_ID (or CLIENT_ID) or DISCORD_CLIENT_SECRET for OAuth2 mode.',
  );
  process.exit(1);
}

const DEFAULT_LINK_FILTER = {
  enabled: false,
  blockDiscordInvites: true,
  allowedDomains: [],
  blockedDomains: [],
};

const DEFAULT_CONFIG = {
  guildId: TARGET_GUILD_ID,
  bugForumChannelId: process.env.BUG_FORUM_CHANNEL_ID || '',
  suggestForumChannelId: process.env.SUGGEST_FORUM_CHANNEL_ID || '',
  logChannelId: process.env.LOG_CHANNEL_ID || '',
  requireTag: true,
  enabledFolders: {
    public: true,
    mod: true,
    admin: true,
    dev: true,
  },
  linkFilter: { ...DEFAULT_LINK_FILTER },
};

function normalizeDomainList(list, fallback = []) {
  const source = Array.isArray(list)
    ? list
    : typeof list === 'string'
      ? list.split(/[\r\n,]+/)
      : fallback;

  const seen = new Set();
  for (const item of source) {
    const cleaned = String(item || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .split('/')[0]
      .replace(/^\*\./, '');
    if (cleaned) seen.add(cleaned);
  }
  return Array.from(seen);
}

function hasGuildAdmin(guild) {
  if (!guild) return false;
  if (guild.owner) return true;
  try {
    return (BigInt(guild.permissions || '0') & ADMIN_PERMISSION) === ADMIN_PERMISSION;
  } catch {
    return false;
  }
}

function normalizeIp(ip) {
  if (!ip) return '';
  return ip.startsWith('::ffff:') ? ip.slice(7) : ip;
}

function isLoopbackRequest(req) {
  const remoteIp = normalizeIp(req.socket?.remoteAddress || req.ip || '');
  const isLoopbackIp = remoteIp === '127.0.0.1' || remoteIp === '::1';
  const hostHeader = String(req.headers.host || '').split(':')[0].toLowerCase();
  const isLocalHost =
    hostHeader === 'localhost' || hostHeader === '127.0.0.1' || hostHeader === '[::1]';
  return isLoopbackIp && isLocalHost && !req.headers['x-forwarded-for'];
}

function buildDevBypassUser() {
  return {
    id: 'local-dev-admin',
    username: 'local-dev',
    globalName: 'Local Dev Admin',
    avatar: null,
    authorized: true,
    inTargetGuild: true,
    isGuildAdmin: true,
    devBypass: true,
  };
}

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
      linkFilter: {
        ...DEFAULT_LINK_FILTER,
        ...(parsed.linkFilter || {}),
        allowedDomains: normalizeDomainList(
          parsed.linkFilter?.allowedDomains,
          DEFAULT_LINK_FILTER.allowedDomains,
        ),
        blockedDomains: normalizeDomainList(
          parsed.linkFilter?.blockedDomains,
          DEFAULT_LINK_FILTER.blockedDomains,
        ),
      },
    };
  } catch (err) {
    if (err.code === 'ENOENT') {
      await saveConfig(DEFAULT_CONFIG);
      return {
        ...DEFAULT_CONFIG,
        enabledFolders: { ...DEFAULT_CONFIG.enabledFolders },
        linkFilter: { ...DEFAULT_LINK_FILTER },
      };
    }
    throw err;
  }
}

async function saveConfig(nextConfig) {
  const tmpPath = `${CONFIG_PATH}.${process.pid}.tmp`;
  await fsp.writeFile(tmpPath, `${JSON.stringify(nextConfig, null, 2)}\n`, 'utf8');
  await fsp.rename(tmpPath, CONFIG_PATH);
}

async function inspectForumChannel(channelId, label, requireTag) {
  const trimmedId = String(channelId || '').trim();
  if (!trimmedId) {
    return {
      label,
      channelId: '',
      configured: false,
      exists: false,
      isForum: false,
      name: null,
      tagCount: 0,
      tags: [],
      warnings: [`${label} channel ID is not configured.`],
    };
  }

  if (!SNOWFLAKE_RE.test(trimmedId)) {
    return {
      label,
      channelId: trimmedId,
      configured: true,
      exists: false,
      isForum: false,
      name: null,
      tagCount: 0,
      tags: [],
      warnings: [`${label} has an invalid snowflake format.`],
    };
  }

  const token = (process.env.DISCORD_TOKEN || '').trim();
  if (!token) {
    return {
      label,
      channelId: trimmedId,
      configured: true,
      exists: false,
      isForum: false,
      name: null,
      tagCount: 0,
      tags: [],
      warnings: ['DISCORD_TOKEN is missing; cannot verify forum tags.'],
    };
  }

  try {
    const res = await fetch(`https://discord.com/api/v10/channels/${trimmedId}`, {
      headers: { Authorization: `Bot ${token}` },
    });

    if (!res.ok) {
      return {
        label,
        channelId: trimmedId,
        configured: true,
        exists: false,
        isForum: false,
        name: null,
        tagCount: 0,
        tags: [],
        warnings: [`Discord API returned HTTP ${res.status} when fetching ${label}.`],
      };
    }

    const channel = await res.json();
    const isForum = channel.type === FORUM_CHANNEL_TYPE;
    const tags = Array.isArray(channel.available_tags)
      ? channel.available_tags.map(tag => ({
          id: tag.id,
          name: tag.name,
          moderated: Boolean(tag.moderated),
        }))
      : [];

    const warnings = [];
    if (!isForum) {
      warnings.push(
        `Channel #${channel.name || trimmedId} is not a Forum channel (type ${channel.type}).`,
      );
    } else if (requireTag && tags.length === 0) {
      warnings.push('requireTag is enabled, but this forum has 0 tags configured in Discord.');
    }

    return {
      label,
      channelId: trimmedId,
      configured: true,
      exists: true,
      isForum,
      name: channel.name || null,
      tagCount: tags.length,
      tags,
      warnings,
    };
  } catch (err) {
    return {
      label,
      channelId: trimmedId,
      configured: true,
      exists: false,
      isForum: false,
      name: null,
      tagCount: 0,
      tags: [],
      warnings: [`Failed to inspect ${label}: ${err.message}`],
    };
  }
}

app.set('trust proxy', IS_PROD ? 1 : 0);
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
      secure: IS_PROD,
      maxAge: 1000 * 60 * 60 * 24 * 7,
    },
  }),
);

function ensureUser(req) {
  if (DEV_BYPASS_ENABLED && isLoopbackRequest(req)) {
    req.session.user = buildDevBypassUser();
    return req.session.user;
  }
  return req.session?.user || null;
}

function requireAuth(req, res, next) {
  const user = ensureUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  if (!user.authorized) {
    return res.status(403).json({
      error: 'Forbidden: requires Administrator permission in the target guild',
    });
  }
  return next();
}

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    mode: DEV_BYPASS_ENABLED ? 'dev-bypass' : 'oauth2',
    targetGuildId: TARGET_GUILD_ID || null,
    botTokenPresent: Boolean(process.env.DISCORD_TOKEN),
  });
});

app.get('/auth/discord', (req, res) => {
  if (DEV_BYPASS_ENABLED && isLoopbackRequest(req)) {
    req.session.user = buildDevBypassUser();
    return res.redirect('/');
  }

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
    return res.redirect('/?auth_error=invalid_state');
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
      return res.redirect('/?auth_error=token_exchange_failed');
    }

    const tokenData = await tokenRes.json();
    const authHeader = { Authorization: `Bearer ${tokenData.access_token}` };

    const [userRes, guildsRes] = await Promise.all([
      fetch('https://discord.com/api/users/@me', { headers: authHeader }),
      fetch('https://discord.com/api/users/@me/guilds', { headers: authHeader }),
    ]);

    if (!userRes.ok || !guildsRes.ok) {
      return res.redirect('/?auth_error=discord_fetch_failed');
    }

    const user = await userRes.json();
    const guilds = await guildsRes.json();
    const targetGuild = TARGET_GUILD_ID
      ? guilds.find(g => g.id === TARGET_GUILD_ID)
      : null;
    const inTargetGuild = TARGET_GUILD_ID ? Boolean(targetGuild) : true;
    const isGuildAdmin = TARGET_GUILD_ID
      ? hasGuildAdmin(targetGuild)
      : guilds.some(hasGuildAdmin);

    req.session.user = {
      id: user.id,
      username: user.username,
      globalName: user.global_name || user.username,
      avatar: user.avatar
        ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128`
        : null,
      authorized: inTargetGuild && isGuildAdmin,
      inTargetGuild,
      isGuildAdmin,
      devBypass: false,
    };

    return res.redirect('/');
  } catch (err) {
    console.error('[DASHBOARD] OAuth2 callback error:', err);
    return res.redirect('/?auth_error=server_error');
  }
});

app.post('/auth/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('devbot.sid');
    res.json({ ok: true });
  });
});

app.get('/api/me', (req, res) => {
  const user = ensureUser(req);
  if (!user) {
    return res.status(401).json({ authenticated: false });
  }
  return res.json({ authenticated: true, user });
});

app.get('/api/config', requireAuth, async (req, res) => {
  const config = await loadConfig();
  res.json({
    config,
    meta: {
      devBypassActive: DEV_BYPASS_ENABLED && isLoopbackRequest(req),
      targetGuildId: TARGET_GUILD_ID || null,
      botTokenPresent: Boolean(process.env.DISCORD_TOKEN),
      updatedAt: new Date().toISOString(),
    },
  });
});

app.get('/api/forums', requireAuth, async (req, res) => {
  const config = await loadConfig();
  const requireTag = Boolean(config.requireTag);

  const [bugForum, suggestForum] = await Promise.all([
    inspectForumChannel(config.bugForumChannelId, 'Bug Forum', requireTag),
    inspectForumChannel(config.suggestForumChannelId, 'Suggest Forum', requireTag),
  ]);

  const warnings = [...bugForum.warnings, ...suggestForum.warnings];
  res.json({
    ok: warnings.length === 0,
    requireTag,
    checkedAt: new Date().toISOString(),
    bugForum,
    suggestForum,
    warnings,
  });
});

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
    const incomingFilter = body.linkFilter || {};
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
      logChannelId: validateSnowflake(
        body.logChannelId ?? current.logChannelId,
        'logChannelId',
      ),
      requireTag:
        typeof body.requireTag === 'boolean' ? body.requireTag : current.requireTag,
      enabledFolders: {
        public: Boolean(body.enabledFolders?.public ?? current.enabledFolders.public),
        mod: Boolean(body.enabledFolders?.mod ?? current.enabledFolders.mod),
        admin: Boolean(body.enabledFolders?.admin ?? current.enabledFolders.admin),
        dev: Boolean(body.enabledFolders?.dev ?? current.enabledFolders.dev),
      },
      linkFilter: {
        enabled:
          typeof incomingFilter.enabled === 'boolean'
            ? incomingFilter.enabled
            : current.linkFilter.enabled,
        blockDiscordInvites:
          typeof incomingFilter.blockDiscordInvites === 'boolean'
            ? incomingFilter.blockDiscordInvites
            : current.linkFilter.blockDiscordInvites,
        allowedDomains:
          incomingFilter.allowedDomains !== undefined
            ? normalizeDomainList(incomingFilter.allowedDomains)
            : current.linkFilter.allowedDomains,
        blockedDomains:
          incomingFilter.blockedDomains !== undefined
            ? normalizeDomainList(incomingFilter.blockedDomains)
            : current.linkFilter.blockedDomains,
      },
    };

    await saveConfig(nextConfig);
    return res.json({ ok: true, config: nextConfig });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

app.use(express.static(path.join(__dirname), { index: 'index.html' }));

app.listen(PORT, () => {
  console.log(
    `[DASHBOARD] Listening on http://127.0.0.1:${PORT}${DEV_BYPASS_ENABLED ? ' (DEV BYPASS: localhost only)' : ' (OAuth2 mode)'}`,
  );
});

module.exports = app;