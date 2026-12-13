require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const { Client, Collection, GatewayIntentBits } = require('discord.js');
const getCommandFiles = require('./utils/getCommandFiles');


function requireEnv(name) {
  const value = process.env[name];
  if (!value || !value.trim()) {
    console.error(`[ERROR] Missing required environment variable: ${name}`);
    process.exit(1);
  }
  return value.trim();
}

const discordToken = requireEnv('DISCORD_TOKEN');

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
client.commands = new Collection();

// Dynamically load all command files from commands/
const commandsPath = path.join(__dirname, 'commands');
if (fs.existsSync(commandsPath)) {
  const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));

  for (const file of commandFiles) {
    const filePath = path.join(commandsPath, file);
    const command = require(filePath);
    if ('data' in command && 'execute' in command) {
      client.commands.set(command.data.name, command);
    } else {
      console.warn(`[WARNING] Command at ${filePath} is missing "data" or "execute".`);
    }
  }
} else {
  console.warn(`[WARNING] Commands directory not found at ${commandsPath}. Skipping command loading.`);
}

// Inside commands loading loop in index.js
const commandFiles = getCommandFiles(commandsPath);

for (const filePath of commandFiles) {
  const command = require(filePath);
  if ('data' in command && 'execute' in command) {
    command.filePath = filePath;
    client.commands.set(command.data.name, command);
  } else {
    console.warn(`[WARNING] Command at ${filePath} is missing "data" or "execute".`);
  }
}

// Dynamically load all event files from events/
const eventsPath = path.join(__dirname, 'events');
if (fs.existsSync(eventsPath)) {
  const eventFiles = fs.readdirSync(eventsPath).filter(file => file.endsWith('.js'));

  for (const file of eventFiles) {
    const filePath = path.join(eventsPath, file);
    const event = require(filePath);
    if ('name' in event && 'execute' in event) {
      if (event.once) {
        client.once(event.name, (...args) => event.execute(...args));
      } else {
        client.on(event.name, (...args) => event.execute(...args));
      }
    } else {
      console.warn(`[WARNING] Event at ${filePath} is missing "name" or "execute".`);
    }
  }
} else {
  console.warn(`[WARNING] Events directory not found at ${eventsPath}. Skipping event loading.`);
}

let isShuttingDown = false;

async function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log(`\n[INFO] Received ${signal}. Shutting down Dev-Bot gracefully...`);

  const forceExitTimer = setTimeout(() => {
    console.warn('[WARNING] Forced exit after shutdown timeout.');
    process.exit(1);
  }, 5000);
  forceExitTimer.unref();

  try {
    client.destroy();
    clearTimeout(forceExitTimer);
    console.log('[INFO] Dev-Bot disconnected cleanly.');
    process.exit(0);
  } catch (error) {
    clearTimeout(forceExitTimer);
    console.error('[ERROR] Error during shutdown:', error);
    process.exit(1);
  }
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

client.login(discordToken);