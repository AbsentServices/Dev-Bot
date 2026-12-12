const { Events } = require('discord.js');

module.exports = {
  name: Events.GuildCreate,
  once: false,
  execute(guild) {
    const memberCount = typeof guild.memberCount === 'number' ? guild.memberCount : 'unknown';
    console.log(`➕ Dev-Bot joined server: "${guild.name}" (ID: ${guild.id}, Members: ${memberCount})`);
  },
};