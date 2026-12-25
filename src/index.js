require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const { Client, Collection, GatewayIntentBits, Events } = require('discord.js');
const getCommandFiles = require('./utils/getCommandFiles');
const { validateEnvConfig, validateForumChannels } = require('./utils/validateConfig');

const envConfig = validateEnvConfig();
const DASHBOARD_CONFIG_PATH = path.resolve(__dirname, '..', 'dashboard', 'config.json');
const COMMANDS_DIR = path.join(__dirname, 'commands');
const KNOWN_FOLDERS = ['public', 'mod', 'admin', 'dev'];

const DEFAULT_DASHBOARD_CONFIG = {
  guildId: envConfig.guildId || '',
  bugForumChannelId: envConfig.bugForumChannelId || '',
  suggestForumChannelId: envConfig.suggestForumChannelId || '',
  requireTag: true,
  enabledFolders: {
    public: true,
    mod: true,
    admin: true,
    dev: true,
  },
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
    };
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.warn(`[WARN] Failed to read ${DASHBOARD_CONFIG_PATH}: ${err.message}`);
    }
    return { ...DEFAULT_DASHBOARD_CONFIG };
  }
}

function isFolderEnabled(filePath, enabledFolders) {
  const relative = path.relative(COMMANDS_DIR, filePath);
  const [topFolder] = relative.split(path.sep);
  if (!topFolder || topFolder === relative) {
    return true; // Root-level command files remain enabled
  }
  if (Object.prototype.hasOwnProperty.call(enabledFolders, topFolder)) {
    return Boolean(enabledFolders[topFolder]);
  }
  return true;
}

function loadCommandsIntoClient(client, enabledFolders) {
  const nextCommands = new Collection();
  const commandFiles = getCommandFiles(COMMANDS_DIR);
  let loadedCount = 0;
  let skippedCount = 0;

  for (const filePath of commandFiles) {
    // Clear cached module so toggling a folder picks up fresh code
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

  client.commands = nextCommands;
  const activeFolders = KNOWN_FOLDERS.filter(f => Boolean(enabledFolders[f]));
  console.log(
    `[INFO] Commands synced: ${loadedCount} loaded, ${skippedCount} disabled (folders: ${activeFolders.join(', ') || 'none'})`,
  );
}

function buildEffectiveConfig(dashboardCfg) {
  return {
    ...envConfig,
    guildId: dashboardCfg.guildId || envConfig.guildId,
    bugForumChannelId: dashboardCfg.bugForumChannelId || envConfig.bugForumChannelId,
    suggestForumChannelId:
      dashboardCfg.suggestForumChannelId || envConfig.suggestForumChannelId,
    requireTag:
      typeof dashboardCfg.requireTag === 'boolean' ? dashboardCfg.requireTag : true,
    enabledFolders: dashboardCfg.enabledFolders,
  };
}

const initialDashboardConfig = readDashboardConfig();
const config = buildEffectiveConfig(initialDashboardConfig);

const client = new Client({
  intents: [GatewayIntentBits.Guilds],
});

client.commands = new Collection();
client.config = config;
client.dashboardConfig = initialDashboardConfig;

loadCommandsIntoClient(client, config.enabledFolders);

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

client.once(Events.ClientReady, async readyClient => {
  console.log(`[INFO] Logged in as ${readyClient.user.tag} (${readyClient.user.id})`);
  await validateForumChannels(readyClient, readyClient.config);
});

client.login(config.token);