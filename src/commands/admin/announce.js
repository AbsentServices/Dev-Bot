const {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
} = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('announce')
    .setDescription('Posts a formatted announcement embed to a server channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addStringOption(option =>
      option
        .setName('message')
        .setDescription('The announcement body text')
        .setRequired(true),
    )
    .addStringOption(option =>
      option
        .setName('title')
        .setDescription('Optional embed title (defaults to Announcement)')
        .setRequired(false),
    )
    .addChannelOption(option =>
      option
        .setName('channel')
        .setDescription('Target channel (defaults to the current channel)')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(false),
    )
    .addRoleOption(option =>
      option
        .setName('mention')
        .setDescription('Optional role to mention with the announcement')
        .setRequired(false),
    ),
  async execute(interaction) {
    if (!interaction.inGuild()) {
      await interaction.reply({
        content: '❌ This command can only be used inside a server.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
      await interaction.reply({
        content: '❌ You need `Administrator` permission to use `/announce`.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const messageText = interaction.options.getString('message', true).trim();
    const titleText = interaction.options.getString('title')?.trim() || '📣 Announcement';
    const targetChannel = interaction.options.getChannel('channel') ?? interaction.channel;
    const roleToMention = interaction.options.getRole('mention');

    if (!messageText) {
      await interaction.reply({
        content: '❌ Announcement message cannot be empty.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (
      !targetChannel ||
      typeof targetChannel.send !== 'function' ||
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

    if (!botPerms?.has(PermissionFlagsBits.SendMessages) || !botPerms?.has(PermissionFlagsBits.EmbedLinks)) {
      await interaction.reply({
        content: `❌ I need **Send Messages** and **Embed Links** permissions in <#${targetChannel.id}>.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle(titleText)
      .setDescription(messageText)
      .setFooter({ text: `Posted by ${interaction.user.tag}` })
      .setTimestamp();

    const allowedMentions = roleToMention
      ? { roles: [roleToMention.id] }
      : { parse: [] };

    try {
      await targetChannel.send({
        content: roleToMention ? `<@&${roleToMention.id}>` : undefined,
        embeds: [embed],
        allowedMentions,
      });

      await interaction.reply({
        content: `✅ Announcement posted in <#${targetChannel.id}>.`,
        flags: MessageFlags.Ephemeral,
      });
    } catch (error) {
      console.error('[ERROR] Failed sending announcement:', error);
      await interaction.reply({
        content: `❌ Could not send the announcement to <#${targetChannel.id}>. Check channel permissions and try again.`,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};