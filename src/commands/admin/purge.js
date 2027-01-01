const {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
} = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('purge')
    .setDescription('Bulk-deletes recent messages (1–100) in a channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addIntegerOption(option =>
      option
        .setName('amount')
        .setDescription('Number of recent messages to delete (1–100)')
        .setMinValue(1)
        .setMaxValue(100)
        .setRequired(true),
    )
    .addChannelOption(option =>
      option
        .setName('channel')
        .setDescription('Target text channel (defaults to current channel)')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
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
        content: '❌ You need `Administrator` permission to use `/purge`.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const amount = interaction.options.getInteger('amount', true);
    const targetChannel = interaction.options.getChannel('channel') ?? interaction.channel;

    if (
      !targetChannel ||
      typeof targetChannel.bulkDelete !== 'function' ||
      ![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(targetChannel.type)
    ) {
      await interaction.reply({
        content: '❌ Please choose a valid server text or announcement channel.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const botMember =
      interaction.guild.members.me ?? (await interaction.guild.members.fetchMe().catch(() => null));
    const botPerms = botMember ? targetChannel.permissionsFor(botMember) : null;

    if (
      !botPerms?.has(PermissionFlagsBits.ViewChannel) ||
      !botPerms?.has(PermissionFlagsBits.ManageMessages)
    ) {
      await interaction.reply({
        content: `❌ I need **View Channel** and **Manage Messages** permissions in <#${targetChannel.id}>.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    try {
      const deleted = await targetChannel.bulkDelete(amount, true);
      const deletedCount = deleted.size;

      const embed = new EmbedBuilder()
        .setColor(0x57f287)
        .setTitle('🧹 Channel Purge Complete')
        .addFields(
          {
            name: 'Channel',
            value: `<#${targetChannel.id}>`,
            inline: true,
          },
          {
            name: 'Requested',
            value: `\`${amount}\``,
            inline: true,
          },
          {
            name: 'Deleted',
            value: `\`${deletedCount}\``,
            inline: true,
          },
        )
        .setFooter({ text: 'Messages older than 14 days cannot be bulk-deleted by Discord' })
        .setTimestamp();

      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    } catch (error) {
      console.error('[ERROR] Failed purging messages:', error);
      await interaction.reply({
        content: `❌ Could not bulk-delete messages in <#${targetChannel.id}>. Verify channel permissions and try again.`,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};