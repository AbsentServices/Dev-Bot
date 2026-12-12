const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('Lists available Dev-Bot slash commands'),
  async execute(interaction) {
    const commands = interaction.client.commands;

    const commandList = commands
      .map(cmd => `• \`/${cmd.data.name}\` — ${cmd.data.description}`)
      .join('\n');

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('🤖 Dev-Bot Commands')
      .setDescription(commandList || 'No commands loaded.')
      .setFooter({ text: 'Run /info for bot and repository details' });

    await interaction.reply({ embeds: [embed] });
  },
};