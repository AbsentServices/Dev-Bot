const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');

function parseInputDate(input) {
  if (!input) {
    return new Date();
  }

  const trimmed = input.trim();
  if (/^-?\d+$/.test(trimmed)) {
    const numeric = Number(trimmed);
    if (!Number.isSafeInteger(numeric)) return null;
    // Treat 13+ digit numbers as milliseconds, otherwise seconds
    const ms = Math.abs(numeric) >= 1e12 ? numeric : numeric * 1000;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('timestamp')
    .setDescription('Generates copyable Discord timestamp tags from a Unix timestamp or date')
    .addStringOption(option =>
      option
        .setName('input')
        .setDescription('Unix seconds/ms or ISO date (e.g. 2026-12-25T18:00:00Z). Defaults to now.')
        .setRequired(false),
    ),
  async execute(interaction) {
    const rawInput = interaction.options.getString('input');
    const date = parseInputDate(rawInput);

    if (!date) {
      await interaction.reply({
        content: '❌ Could not parse that date or Unix timestamp. Try a Unix timestamp (e.g. `1798221600`) or ISO string (e.g. `2026-12-25T18:00:00Z`).',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const unix = Math.floor(date.getTime() / 1000);
    const styles = ['R', 'F', 'f', 'D', 'd', 'T', 't'];
    const rows = styles.map(style => `\`<t:${unix}:${style}>\` → <t:${unix}:${style}>`);

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('🕒 Discord Timestamp Generator')
      .addFields(
        {
          name: 'Unix (Seconds)',
          value: `\`${unix}\``,
          inline: true,
        },
        {
          name: 'UTC Reference',
          value: `\`${date.toISOString()}\``,
          inline: true,
        },
        {
          name: 'Copyable Markdown & Live Preview',
          value: rows.join('\n'),
          inline: false,
        },
      )
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  },
};