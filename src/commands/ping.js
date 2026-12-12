const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Checks Dev-Bot roundtrip and Discord API latency'),
  async execute(interaction) {
    const sent = await interaction.reply({
      content: '📡 Measuring latency...',
      fetchReply: true,
    });

    const roundtripLatency = sent.createdTimestamp - interaction.createdTimestamp;
    const rawWsPing = interaction.client.ws.ping;
    const apiLatency = rawWsPing >= 0 ? `${Math.round(rawWsPing)}ms` : 'Measuring...';

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('🏓 Pong!')
      .addFields(
        {
          name: 'Roundtrip Latency',
          value: `\`${roundtripLatency}ms\``,
          inline: true,
        },
        {
          name: 'Discord API Ping',
          value: `\`${apiLatency}\``,
          inline: true,
        },
      )
      .setTimestamp();

    await interaction.editReply({ content: null, embeds: [embed] });
  },
};