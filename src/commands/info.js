const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

function formatUptime(totalSeconds) {
  const seconds = Math.floor(totalSeconds % 60);
  const minutes = Math.floor((totalSeconds / 60) % 60);
  const hours = Math.floor((totalSeconds / 3600) % 24);
  const days = Math.floor(totalSeconds / 86400);

  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  parts.push(`${seconds}s`);

  return parts.join(' ');
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('info')
    .setDescription('Shows Dev-Bot status, uptime, and community links'),
  async execute(interaction) {
    const uptime = formatUptime(process.uptime());
    const ping = Math.round(interaction.client.ws.ping);
    const guildCount = interaction.client.guilds.cache.size;

    const embed = new EmbedBuilder()
      .setColor(0x57f287)
      .setTitle('ℹ️ About Dev-Bot')
      .setDescription('An open-source Discord bot built with `discord.js` by community contributors.')
      .addFields(
        { name: 'Bot Account', value: interaction.client.user.tag, inline: true },
        { name: 'Uptime', value: uptime, inline: true },
        { name: 'WebSocket Ping', value: ping >= 0 ? `${ping}ms` : 'Measuring...', inline: true },
        { name: 'Servers', value: `${guildCount}`, inline: true },
        {
          name: 'Community & Repo',
          value: '[Discord Server](https://discord.gg/SD5AsvPrZW) • [GitHub Repo](https://github.com/AbsentServices/Dev-Bot)',
          inline: false,
        },
      );

    await interaction.reply({ embeds: [embed] });
  },
};