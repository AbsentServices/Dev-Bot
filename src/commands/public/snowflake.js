const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');

const DISCORD_EPOCH = 1420070400000n;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('snowflake')
    .setDescription('Decodes a Discord Snowflake ID into its creation timestamp and metadata')
    .addStringOption(option =>
      option
        .setName('id')
        .setDescription('The Discord Snowflake ID (user, message, server, role, or channel)')
        .setRequired(true),
    ),
  async execute(interaction) {
    const rawId = interaction.options.getString('id', true).trim();

    if (!/^\d{15,21}$/.test(rawId)) {
      await interaction.reply({
        content: '❌ Please provide a valid numeric Discord Snowflake ID (15–21 digits).',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const snowflake = BigInt(rawId);
    const timestampMs = Number((snowflake >> 22n) + DISCORD_EPOCH);
    const unixSeconds = Math.floor(timestampMs / 1000);
    const workerId = Number((snowflake & 0x3e0000n) >> 17n);
    const processId = Number((snowflake & 0x1f000n) >> 12n);
    const increment = Number(snowflake & 0xfffn);
    const isoDate = new Date(timestampMs).toISOString();

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('❄️ Discord Snowflake Breakdown')
      .addFields(
        {
          name: 'Snowflake ID',
          value: `\`${rawId}\``,
          inline: true,
        },
        {
          name: 'Unix Timestamp',
          value: `\`${unixSeconds}\``,
          inline: true,
        },
        {
          name: 'ISO 8601 (UTC)',
          value: `\`${isoDate}\``,
          inline: false,
        },
        {
          name: 'Created (Discord Time)',
          value: `<t:${unixSeconds}:F> (<t:${unixSeconds}:R>)`,
          inline: false,
        },
        {
          name: 'Worker ID',
          value: `\`${workerId}\``,
          inline: true,
        },
        {
          name: 'Process ID',
          value: `\`${processId}\``,
          inline: true,
        },
        {
          name: 'Increment',
          value: `\`${increment}\``,
          inline: true,
        },
      )
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  },
};