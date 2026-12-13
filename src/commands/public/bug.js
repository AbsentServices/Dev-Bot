const {
  SlashCommandBuilder,
  EmbedBuilder,
  ChannelType,
  PermissionFlagsBits,
} = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('bug')
    .setDescription('Submits a bug report to the bug tracker forum')
    .setDMPermission(false)
    .addStringOption(option =>
      option
        .setName('title')
        .setDescription('Short summary of the bug (used as the forum post title)')
        .setMaxLength(100)
        .setRequired(true),
    )
    .addStringOption(option =>
      option
        .setName('description')
        .setDescription('Detailed steps to reproduce, expected behavior, and actual behavior')
        .setMaxLength(2000)
        .setRequired(true),
    ),
  async execute(interaction) {
    if (!interaction.inGuild() || !interaction.guild) {
      await interaction.reply({
        content: '❌ This command can only be used inside a server.',
        ephemeral: true,
      });
      return;
    }

    const forumChannelId = process.env.BUG_FORUM_CHANNEL_ID?.trim();
    if (!forumChannelId) {
      await interaction.reply({
        content: '❌ Bug reporting is not configured yet (`BUG_FORUM_CHANNEL_ID` is missing).',
        ephemeral: true,
      });
      return;
    }

    const title = interaction.options.getString('title', true).trim();
    const description = interaction.options.getString('description', true).trim();

    if (!title || !description) {
      await interaction.reply({
        content: '❌ Both a bug title and description are required.',
        ephemeral: true,
      });
      return;
    }

    await interaction.deferReply({ ephemeral: true });

    try {
      const forumChannel =
        interaction.guild.channels.cache.get(forumChannelId) ??
        (await interaction.guild.channels.fetch(forumChannelId).catch(() => null));

      if (!forumChannel || forumChannel.type !== ChannelType.GuildForum) {
        await interaction.editReply({
          content: '❌ The configured `BUG_FORUM_CHANNEL_ID` is not a valid Forum channel in this server.',
        });
        return;
      }

      const botMember =
        interaction.guild.members.me ?? (await interaction.guild.members.fetchMe().catch(() => null));
      const botPerms = botMember ? forumChannel.permissionsFor(botMember) : null;

      if (
        !botPerms?.has(PermissionFlagsBits.ViewChannel) ||
        !botPerms?.has(PermissionFlagsBits.SendMessages) ||
        !botPerms?.has(PermissionFlagsBits.CreatePublicThreads)
      ) {
        await interaction.editReply({
          content: `❌ I need **View Channel**, **Send Messages**, and **Create Public Threads** permissions in <#${forumChannel.id}>.`,
        });
        return;
      }

      const reportEmbed = new EmbedBuilder()
        .setColor(0xed4245)
        .setTitle(`🐞 ${title}`)
        .setDescription(description)
        .addFields(
          {
            name: 'Reported By',
            value: `<@${interaction.user.id}> (\`${interaction.user.tag}\`)`,
            inline: true,
          },
          {
            name: 'Source Channel',
            value: interaction.channel ? `<#${interaction.channel.id}>` : 'Unknown',
            inline: true,
          },
        )
        .setFooter({ text: `Reporter ID: ${interaction.user.id}` })
        .setTimestamp();

      const appliedTags = [];
      if (forumChannel.flags?.has('RequireTag') && forumChannel.availableTags.length > 0) {
        const unmoderatedTag = forumChannel.availableTags.find(tag => !tag.moderated);
        if (unmoderatedTag) {
          appliedTags.push(unmoderatedTag.id);
        }
      }

      const thread = await forumChannel.threads.create({
        name: title.slice(0, 100),
        message: {
          embeds: [reportEmbed],
        },
        appliedTags: appliedTags.length > 0 ? appliedTags : undefined,
        reason: `Bug report submitted by ${interaction.user.tag} (${interaction.user.id})`,
      });

      await interaction.editReply({
        content: `✅ Your bug report has been posted in <#${thread.id}>!`,
      });
    } catch (error) {
      console.error('[ERROR] Failed creating bug report forum post:', error);
      await interaction.editReply({
        content: '❌ Could not create the bug report forum post. Check channel settings and try again.',
      });
    }
  },
};