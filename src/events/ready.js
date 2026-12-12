const { Events } = require('discord.js');

module.exports = {
  name: Events.ClientReady,
  once: true,
  execute(readyClient) {
    console.log(`✅ Dev-Bot is online! Logged in as ${readyClient.user.tag}`);
  },
};