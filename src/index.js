/*const fs = require('node:fs');*/
/*const path = require('node:path');
const { Client, Collection, GatewayIntentBits, Events } = require('discord.js');
const getCommandFiles = require('./utils/getCommandFiles');
const { validateEnvConfig, validateForumChannels } = require('./utils/validateConfig');*/


require('dotenv').config();
const path = require('node:path');
const { Client, Collection, GatewayIntentBits, Events } = require('discord.js');
const getCommandFiles = require('./utils/getCommandFiles');
const { validateEnvConfig, validateForumChannels } = require('./utils/validateConfig');

const config = validateEnvConfig();


// Start the dashboard Express server alongside the bot
//require('../dashboard/server');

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

client.once(Events.ClientReady, async readyClient => {
  console.log(`[INFO] Logged in as ${readyClient.user.tag} (${readyClient.user.id})`);
  await validateForumChannels(readyClient, config);
});

client.login(config.token);