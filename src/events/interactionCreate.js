const { Events, MessageFlags } = require('discord.js');
const { evaluateCommandExecution } = require('../utils/commandFolderGuard');

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction, client) {
    if (!interaction.isChatInputCommand()) return;

    const check = evaluateCommandExecution(interaction, client);
    if (!check.allowed) {
      console.warn(
        `[WARN] Blocked /${interaction.commandName} (${check.reason}${check.folder ? `: ${check.folder}/` : ''}) for user ${interaction.user.id}`,
      );

      const payload = {
        content: check.message,
        flags: MessageFlags.Ephemeral,
      };

      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(payload).catch(() => {});
      } else {
        await interaction.reply(payload).catch(() => {});
      }
      return;
    }

    await check.command.execute(interaction, client);
  },
};