const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
/*const formatUptime = require('../utils/formatUptime');*/
const formatUptime = require('../../utils/formatUptime');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('info')
    .setDescription('Shows information about Dev-Bot and community links'),
  async execute(interaction) {
    const botTag = interaction.client.user ? interaction.client.user.tag : 'Dev-Bot';
    const uptime = formatUptime(process.uptime());

    const embed = new EmbedBuilder()
      .setColor(0x57f287)
      .setTitle('ℹ️ About Dev-Bot')
      .setDescription(
        'An open-source Discord bot built with `discord.js` v14 using modular commands and event handlers.',
      )
      .addFields(
        {
          name: 'Bot Account',
          value: `\`${botTag}\``,
          inline: true,
        },
        {
          name: 'Uptime',
          value: `\`${uptime}\``,
          inline: true,
        },
        {
          name: 'Runtime',
          value: `Node \`${process.version}\``,
          inline: true,
        },
        {
          name: 'Community & Repository',
          value:
            '[Discord Community](https://discord.gg/SD5AsvPrZW) • [GitHub Repository](https://github.com/AbsentServices/Dev-Bot)',
          inline: false,
        },
      )
      .setFooter({ text: 'Use /status for live runtime metrics or /help for commands' })
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  },
};