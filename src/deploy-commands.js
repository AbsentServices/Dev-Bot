require('dotenv').config();
const { REST, Routes } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');
const getCommandFiles = require('./utils/getCommandFiles');

function requireEnv(name) {
  const value = process.env[name];
  if (!value || !value.trim()) {
    console.error(`[ERROR] Missing required environment variable: ${name}`);
    process.exit(1);
  }
  return value.trim();
}

function optionalEnv(name) {
  const value = process.env[name];
  return value && value.trim() ? value.trim() : null;
}

const discordToken = requireEnv('DISCORD_TOKEN');
const clientId = requireEnv('CLIENT_ID');
const guildId = optionalEnv('GUILD_ID');

const commands = [];
const commandsPath = path.join(__dirname, 'commands');

if (fs.existsSync(commandsPath)) {
  const commandFiles = getCommandFiles(commandsPath);

  for (const filePath of commandFiles) {
    const command = require(filePath);
    if ('data' in command && 'execute' in command) {
      commands.push(command.data.toJSON());
    } else {
      console.warn(`[WARNING] Command at ${filePath} is missing "data" or "execute".`);
    }
  }
} else {
  console.warn(`[WARNING] Commands directory not found at ${commandsPath}. Deploying 0 slash commands.`);
}

const rest = new REST().setToken(discordToken);

(async () => {
  try {
    const scopeLabel = guildId ? `test guild (${guildId})` : 'globally across all servers';
    const route = guildId
      ? Routes.applicationGuildCommands(clientId, guildId)
      : Routes.applicationCommands(clientId);

    console.log(`Refreshing ${commands.length} slash command(s) ${scopeLabel}...`);
    await rest.put(route, { body: commands });
    console.log(`✅ Successfully reloaded slash commands ${scopeLabel}.`);
  } catch (error) {
    console.error('[ERROR] Failed deploying slash commands:', error);
    process.exitCode = 1;
  }
})();