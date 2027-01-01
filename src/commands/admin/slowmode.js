const {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
} = require('discord.js');

const MAX_SLOWMODE_SECONDS = 21600;

function formatSlowmodeDuration(seconds) {
  if (seconds <= 0) return 'Off (0s)';

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;

  const parts = [];
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (remainingSeconds > 0) parts.push(`${remainingSeconds}s`);

  return `${parts.join(' ')} (${seconds}s)`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('slowmode')
    .setDescription('Sets or disables slowmode on a channel (0–21600 seconds)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addIntegerOption(option =>
      option
        .setName('seconds')
        .setDescription('Slowmode delay in seconds (0 disables slowmode, max 21600)')
        .setMinValue(0)
        .setMaxValue(MAX_SLOWMODE_SECONDS)
        .setRequired(true),
    )
    .addChannelOption(option =>
      option
        .setName('channel')
        .setDescription('Target channel (defaults to the current channel)')
        .addChannelTypes(
          ChannelType.GuildText,
          ChannelType.GuildAnnouncement,
          ChannelType.PublicThread,
          ChannelType.PrivateThread,
          ChannelType.AnnouncementThread,
        )
        .setRequired(false),
    )
    .addStringOption(option =>
      option
        .setName('reason')
        .setDescription('Optional audit log reason')
        .setMaxLength(512)
        .setRequired(false),
    ),
  async execute(interaction) {
    if (!interaction.inGuild() || !interaction.guild) {
      await interaction.reply({
        content: '❌ This command can only be used inside a server.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
      await interaction.reply({
        content: '❌ You need `Administrator` permission to use `/slowmode`.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const seconds = interaction.options.getInteger('seconds', true);
    const targetChannel = interaction.options.getChannel('channel') ?? interaction.channel;
    const reason = interaction.options.getString('reason')?.trim() ||
      `Slowmode set to ${seconds}s by ${interaction.user.tag}`;

    if (!targetChannel || typeof targetChannel.setRateLimitPerUser !== 'function') {
      await interaction.reply({
        content: '❌ Please select a text, announcement, or thread channel that supports slowmode.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const botMember =
      interaction.guild.members.me ?? (await interaction.guild.members.fetchMe().catch(() => null));
    const botPerms = botMember ? targetChannel.permissionsFor(botMember) : null;

    if (!botPerms?.has(PermissionFlagsBits.ManageChannels)) {
      await interaction.reply({
        content: `❌ I need **Manage Channels** permission to update slowmode in <#${targetChannel.id}>.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    try {
      await targetChannel.setRateLimitPerUser(seconds, reason);

      const embed = new EmbedBuilder()
        .setColor(seconds > 0 ? 0x5865f2 : 0x57f287)
        .setTitle('🐢 Channel Slowmode Updated')
        .addFields(
          {
            name: 'Channel',
            value: `<#${targetChannel.id}>`,
            inline: true,
          },
          {
            name: 'Slowmode',
            value: `\`${formatSlowmodeDuration(seconds)}\``,
            inline: true,
          },
          {
            name: 'Updated By',
            value: `${interaction.user.tag}`,
            inline: true,
          },
        )
        .setTimestamp();

      if (interaction.options.getString('reason')?.trim()) {
        embed.addFields({
          name: 'Reason',
          value: interaction.options.getString('reason').trim(),
          inline: false,
        });
      }

      await interaction.reply({ embeds: [embed] });
    } catch (error) {
      console.error('[ERROR] Failed updating slowmode:', error);
      await interaction.reply({
        content: `❌ Could not update slowmode in <#${targetChannel.id}>. Check my channel permissions and try again.`,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};