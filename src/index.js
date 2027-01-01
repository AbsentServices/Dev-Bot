require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const {
  Client,
  Collection,
  GatewayIntentBits,
  Events,
  REST,
  Routes,
  PermissionFlagsBits,
  EmbedBuilder,
} = require('discord.js');
const getCommandFiles = require('./utils/getCommandFiles');
const { inspectMessageLinks } = require('./utils/linkFilter');
const { validateEnvConfig, validateForumChannels } = require('./utils/validateConfig');

const envConfig = validateEnvConfig();
const DASHBOARD_CONFIG_PATH = path.resolve(__dirname, '..', 'dashboard', 'config.json');
const COMMANDS_DIR = path.join(__dirname, 'commands');
const KNOWN_FOLDERS = ['public', 'mod', 'admin', 'dev'];

const DEFAULT_LINK_FILTER = {
  enabled: false,
  blockDiscordInvites: true,
  allowedDomains: [],
  blockedDomains: [],
};

const DEFAULT_DASHBOARD_CONFIG = {
  guildId: envConfig.guildId || '',
  bugForumChannelId: envConfig.bugForumChannelId || '',
  suggestForumChannelId: envConfig.suggestForumChannelId || '',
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

function readDashboardConfig() {
  try {
    const raw = fs.readFileSync(DASHBOARD_CONFIG_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_DASHBOARD_CONFIG,
      ...parsed,
      enabledFolders: {
        ...DEFAULT_DASHBOARD_CONFIG.enabledFolders,
        ...(parsed.enabledFolders || {}),
      },
      linkFilter: {
        ...DEFAULT_LINK_FILTER,
        ...(parsed.linkFilter || {}),
        allowedDomains: Array.isArray(parsed.linkFilter?.allowedDomains)
          ? parsed.linkFilter.allowedDomains
          : DEFAULT_LINK_FILTER.allowedDomains,
        blockedDomains: Array.isArray(parsed.linkFilter?.blockedDomains)
          ? parsed.linkFilter.blockedDomains
          : DEFAULT_LINK_FILTER.blockedDomains,
      },
    };
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.warn(`[WARN] Failed to read ${DASHBOARD_CONFIG_PATH}: ${err.message}`);
    }
    return {
      ...DEFAULT_DASHBOARD_CONFIG,
      enabledFolders: { ...DEFAULT_DASHBOARD_CONFIG.enabledFolders },
      linkFilter: { ...DEFAULT_LINK_FILTER },
    };
  }
}

function isFolderEnabled(filePath, enabledFolders) {
  const relative = path.relative(COMMANDS_DIR, filePath);
  const [topFolder] = relative.split(path.sep);
  if (!topFolder || topFolder === relative) {
    return true;
  }
  if (Object.prototype.hasOwnProperty.call(enabledFolders, topFolder)) {
    return Boolean(enabledFolders[topFolder]);
  }
  return true;
}

function loadCommandsIntoClient(targetClient, enabledFolders) {
  const nextCommands = new Collection();
  const commandFiles = getCommandFiles(COMMANDS_DIR);
  let loadedCount = 0;
  let skippedCount = 0;

  for (const filePath of commandFiles) {
    delete require.cache[require.resolve(filePath)];

    if (!isFolderEnabled(filePath, enabledFolders)) {
      skippedCount += 1;
      continue;
    }

    const command = require(filePath);
    if (command?.data?.name && typeof command.execute === 'function') {
      command.filePath = filePath;
      nextCommands.set(command.data.name, command);
      loadedCount += 1;
    } else {
      console.warn(`[WARN] Skipping invalid command file: ${filePath}`);
    }
  }

  targetClient.commands = nextCommands;
  const activeFolders = KNOWN_FOLDERS.filter(folder => Boolean(enabledFolders[folder]));
  console.log(
    `[INFO] Commands synced: ${loadedCount} loaded, ${skippedCount} disabled (folders: ${activeFolders.join(', ') || 'none'})`,
  );
}

function buildEffectiveConfig(dashboardCfg) {
  return {
    ...envConfig,
    guildId: (dashboardCfg.guildId || envConfig.guildId || '').trim(),
    bugForumChannelId: (
      dashboardCfg.bugForumChannelId ||
      envConfig.bugForumChannelId ||
      ''
    ).trim(),
    suggestForumChannelId: (
      dashboardCfg.suggestForumChannelId ||
      envConfig.suggestForumChannelId ||
      ''
    ).trim(),
    logChannelId: (dashboardCfg.logChannelId || process.env.LOG_CHANNEL_ID || '').trim(),
    requireTag:
      typeof dashboardCfg.requireTag === 'boolean' ? dashboardCfg.requireTag : true,
    enabledFolders: dashboardCfg.enabledFolders,
    linkFilter: dashboardCfg.linkFilter,
  };
}

const initialDashboardConfig = readDashboardConfig();
const effectiveConfig = buildEffectiveConfig(initialDashboardConfig);

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

client.commands = new Collection();
client.config = effectiveConfig;
client.dashboardConfig = initialDashboardConfig;

loadCommandsIntoClient(client, effectiveConfig.enabledFolders);

const eventsDir = path.join(__dirname, 'events');
for (const file of fs.readdirSync(eventsDir).filter(name => name.endsWith('.js'))) {
  const event = require(path.join(eventsDir, file));
  const listen = event.once ? 'once' : 'on';
  client[listen](event.name, (...args) => event.execute(...args));
}

process.on('unhandledRejection', reason => {
  console.error('[DEBUG][UNHANDLED_REJECTION]', reason);
});

process.on('uncaughtException', err => {
  console.error('[DEBUG][UNCAUGHT_EXCEPTION]', err);
});

let syncCommandsPromise = null;
let lastSyncedCommandsHash = '';

async function syncGuildCommands(readyClient, targetConfig, reason = 'reload') {
  const guildId = (targetConfig.guildId || process.env.GUILD_ID || '').trim();
  const applicationId =
    readyClient.application?.id ||
    targetConfig.clientId ||
    envConfig.clientId ||
    process.env.CLIENT_ID;
  const token = targetConfig.token || envConfig.token || process.env.DISCORD_TOKEN;

  if (!guildId || !applicationId || !token) {
    console.warn('[WARN] Skipping guild slash sync: missing guildId, applicationId, or token.');
    return;
  }

  const payload = Array.from(readyClient.commands.values()).map(cmd => cmd.data.toJSON());
  const nextHash = JSON.stringify(payload);
  if (nextHash === lastSyncedCommandsHash && reason !== 'ready') {
    return;
  }

  if (syncCommandsPromise) {
    return syncCommandsPromise;
  }

  syncCommandsPromise = (async () => {
    try {
      const rest = new REST({ version: '10' }).setToken(token);
      await rest.put(
        Routes.applicationGuildCommands(applicationId, guildId),
        { body: payload },
      );
      lastSyncedCommandsHash = nextHash;
      console.log(
        `[INFO] Synced ${payload.length} guild slash commands to ${guildId} (${reason})`,
      );
    } catch (err) {
      console.error(`[ERROR] Guild slash command sync failed (${reason}):`, err);
    } finally {
      syncCommandsPromise = null;
    }
  })();

  return syncCommandsPromise;
}

async function sendModLogEmbed(targetClient, embed) {
  const channelId = (targetClient.config?.logChannelId || '').trim();
  if (!channelId || !targetClient.isReady()) return;

  try {
    const channel =
      targetClient.channels.cache.get(channelId) ||
      (await targetClient.channels.fetch(channelId).catch(() => null));

    if (!channel || !channel.isTextBased() || typeof channel.send !== 'function') {
      console.warn(`[WARN] Log channel ${channelId} is missing or not text-based.`);
      return;
    }

    await channel.send({ embeds: [embed] });
  } catch (err) {
    console.warn(`[WARN] Failed to send log embed to ${channelId}: ${err.message}`);
  }
}

let reloadTimer = null;
function applyDashboardConfigReload(reason = 'change') {
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(async () => {
    const latestDashboard = readDashboardConfig();
    const nextConfig = buildEffectiveConfig(latestDashboard);

    client.dashboardConfig = latestDashboard;
    client.config = nextConfig;
    loadCommandsIntoClient(client, nextConfig.enabledFolders);

    if (client.isReady()) {
      await validateForumChannels(client, nextConfig);
      await syncGuildCommands(client, nextConfig, reason);
    }
    console.log(`[INFO] Reloaded dashboard/config.json (${reason})`);
  }, 150);
}

client.reloadDashboardConfig = applyDashboardConfigReload;

fs.watchFile(DASHBOARD_CONFIG_PATH, { interval: 1000 }, (curr, prev) => {
  if (curr.mtimeMs !== prev.mtimeMs || curr.size !== prev.size) {
    applyDashboardConfigReload('file-watch');
  }
});

client.on(Events.MessageCreate, async message => {
  if (!message.inGuild() || message.author.bot) return;

  const targetGuildId = client.config.guildId;
  if (targetGuildId && message.guildId !== targetGuildId) return;

  const perms = message.member?.permissions;
  if (
    perms?.has(PermissionFlagsBits.Administrator) ||
    perms?.has(PermissionFlagsBits.ManageGuild)
  ) {
    return;
  }

  const result = inspectMessageLinks(message.content, client.config.linkFilter);
  if (!result.flagged) return;

  console.warn(
    `[WARN] Link filter flagged message ${message.id} from ${message.author.tag} (${message.author.id}) in #${message.channel?.name || message.channelId}: ${result.reason}`,
  );

  const deleted = message.deletable
    ? await message
        .delete()
        .then(() => true)
        .catch(err => {
          console.warn(`[WARN] Failed to delete flagged message ${message.id}: ${err.message}`);
          return false;
        })
    : false;

  const snippet = (message.content || '').slice(0, 500) || '*[empty]*';
  const logEmbed = new EmbedBuilder()
    .setColor(0xf23f43)
    .setTitle('Link Filter Action')
    .addFields(
      { name: 'User', value: `${message.author.tag} (\`${message.author.id}\`)`, inline: true },
      { name: 'Channel', value: `<#${message.channelId}>`, inline: true },
      { name: 'Action', value: deleted ? 'Deleted' : 'Flagged (missing perms)', inline: true },
      { name: 'Reason', value: `\`${result.reason}\``, inline: false },
      { name: 'Content', value: snippet, inline: false },
    )
    .setTimestamp();

  await sendModLogEmbed(client, logEmbed);
});

client.once(Events.ClientReady, async readyClient => {
  await validateForumChannels(readyClient, client.config);
  await syncGuildCommands(readyClient, client.config, 'ready');
});

client.login(effectiveConfig.token).catch(err => {
  console.error(`[ERROR] Bot login failed: ${err.message}`);
  console.error('[ERROR] Check DISCORD_TOKEN and the required gateway intents, then restart.');
  process.exit(1);
});
