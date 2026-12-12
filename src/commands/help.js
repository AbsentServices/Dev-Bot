const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('help')

    .setDescription('Lists all available Dev-Bot slash commands'),
  async execute(interaction) {
    const commands = interaction.client.commands;

    const commandLines = commands
      ? [...commands.values()]
          .sort((a, b) => a.data.name.localeCompare(b.data.name))
          .map(cmd => `• \`/${cmd.data.name}\` — ${cmd.data.description}`)
      : [];

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('📖 Dev-Bot Commands')
      .setDescription(
        commandLines.length > 0
          ? commandLines.join('\n')
          : 'No slash commands are currently loaded.',
      )
      .setFooter({ text: 'Use /info for bot status and community links' })
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  },
};