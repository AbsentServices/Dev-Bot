const { Events } = require('discord.js');

module.exports = {
  name: Events.GuildDelete,
  once: false,
  execute(guild) {
    const memberCount = typeof guild.memberCount === 'number' ? guild.memberCount : 'unknown';
    console.log(`➖ Dev-Bot left or was removed from server: "${guild.name}" (ID: ${guild.id}, Members: ${memberCount})`);
  },
};