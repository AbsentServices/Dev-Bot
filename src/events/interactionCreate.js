const { Events } = require('discord.js');

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction) {
    if (interaction.isAutocomplete()) {
      const command = interaction.client.commands?.get(interaction.commandName);

      if (!command || typeof command.autocomplete !== 'function') {
        await interaction.respond([]).catch(() => {});
        return;
      }

      try {
        await command.autocomplete(interaction);
      } catch (error) {
        console.error(`[ERROR] Autocomplete failed for /${interaction.commandName}:`, error);
        await interaction.respond([]).catch(() => {});
      }
      return;
    }

    if (!interaction.isChatInputCommand()) return;

    const command = interaction.client.commands?.get(interaction.commandName);
    if (!command) {
      await interaction.reply({
        content: `❌ No command matching \`/${interaction.commandName}\` was found.`,
        ephemeral: true,
      }).catch(() => {});
      return;
    }

    // Keep your existing permission guard / dev allowlist check here before execute:
    // const allowed = await checkCommandPermission(interaction, command);
    // if (!allowed) return;

    try {
      await command.execute(interaction);
    } catch (error) {
      console.error(`[ERROR] Executing /${interaction.commandName}:`, error);
      const errorPayload = {
        content: '❌ There was an error while executing this command.',
        ephemeral: true,
      };

      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(errorPayload).catch(() => {});
      } else {
        await interaction.reply(errorPayload).catch(() => {});
      }
    }
  },
};