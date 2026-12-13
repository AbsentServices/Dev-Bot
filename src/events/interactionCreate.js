const { Events } = require('discord.js');
const { hasRequiredFolderPermissions } = require('../utils/checkCommandPermission');

module.exports = {
  name: Events.InteractionCreate,
  once: false,
  async execute(interaction) {
    if (!interaction.isChatInputCommand()) return;

    const command = interaction.client.commands.get(interaction.commandName);
    if (!command) {
      console.warn(`[WARNING] No command matching /${interaction.commandName} was found.`);
      return;
    }

    const permCheck = hasRequiredFolderPermissions(interaction, command);
    if (!permCheck.allowed) {
      await interaction.reply({
        content: permCheck.reason,
        ephemeral: true,
      });
      return;
    }

    try {
      await command.execute(interaction);
    } catch (error) {
      console.error(`[ERROR] Failed executing /${interaction.commandName}:`, error);
      const reply = {
        content: 'There was an error executing this command!',
        ephemeral: true,
      };
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(reply);
      } else {
        await interaction.reply(reply);
      }
    }
  },
};