const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const formatUptime = require('../../utils/formatUptime');
const { isBotDeveloper } = require('../../utils/checkCommandPermission');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('status')
    .setDescription('Displays Dev-Bot uptime, memory usage, ping, and server count'),
  async execute(interaction) {
    if (!isBotDeveloper(interaction.user?.id)) {
      await interaction.reply({
        content: '❌ This command is restricted to Dev-Bot developers.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const uptime = formatUptime(process.uptime());
    const rssMegabytes = (process.memoryUsage().rss / (1024 * 1024)).toFixed(1);
    const guildCount = interaction.client.guilds.cache.size;
    const rawWsPing = interaction.client.ws.ping;
    const wsPing = rawWsPing >= 0 ? `${Math.round(rawWsPing)}ms` : 'Measuring...';

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('📊 Dev-Bot Status')
      .addFields(
        {
          name: 'Uptime',
          value: `\`${uptime}\``,
          inline: true,
        },
        {
          name: 'Memory (RSS)',
          value: `\`${rssMegabytes} MB\``,
          inline: true,
        },
        {
          name: 'Servers',
          value: `\`${guildCount}\``,
          inline: true,
        },
        {
          name: 'WebSocket Ping',
          value: `\`${wsPing}\``,
          inline: true,
        },
        {
          name: 'Node.js',
          value: `\`${process.version}\``,
          inline: true,
        },
      )
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  },
};