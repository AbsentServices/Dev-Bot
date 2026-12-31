require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const { Client, Collection, GatewayIntentBits, Events, REST, Routes } = require('discord.js');
const getCommandFiles = require('./utils/getCommandFiles');
const { validateEnvConfig, validateForumChannels } = require('./utils/validateConfig');

const config = validateEnvConfig();

// Start the dashboard Express server alongside the bot
// require('../dashboard/server');

const client = new Client({
  intents: [GatewayIntentBits.Guilds],
});

client.commands = new Collection();
client.config = config;

const commandsDir = path.join(__dirname, 'commands');
const commandFiles = getCommandFiles(commandsDir);

for (const filePath of commandFiles) {
  const command = require(filePath);
  if (command?.data?.name && typeof command.execute === 'function') {
    command.filePath = filePath;
    client.commands.set(command.data.name, command);
  } else {
    console.warn(`[WARN] Skipping invalid command file: ${filePath}`);
  }
}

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
    config.clientId ||
    process.env.CLIENT_ID;
  const token = targetConfig.token || config.token || process.env.DISCORD_TOKEN;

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

client.once(Events.ClientReady, async readyClient => {
  await validateForumChannels(readyClient, client.config);
  await syncGuildCommands(readyClient, client.config, 'ready');
});

client.login(config.token);
