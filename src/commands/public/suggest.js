const {
  SlashCommandBuilder,
  EmbedBuilder,
  ChannelType,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');

function resolveSuggestForumChannelId() {
  return (
    process.env.SUGGEST_FORUM_CHANNEL_ID?.trim() ||
    process.env.BUG_FORUM_CHANNEL_ID?.trim() ||
    null
  );
}

async function resolveForumChannel(interaction, forumChannelId) {
  return (
    interaction.guild.channels.cache.get(forumChannelId) ??
    (await interaction.guild.channels.fetch(forumChannelId).catch(() => null))
  );
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('suggest')
    .setDescription('Submits a feature or server suggestion to the suggestions forum')
    .setDMPermission(false)
    .addStringOption(option =>
      option
        .setName('title')
        .setDescription('Short summary of your suggestion (used as the forum post title)')
        .setMaxLength(100)
        .setRequired(true),
    )
    .addStringOption(option =>
      option
        .setName('description')
        .setDescription('Explain how the suggestion works and why it helps')
        .setMaxLength(2000)
        .setRequired(true),
    )
    .addStringOption(option =>
      option
        .setName('tag')
        .setDescription('Optional forum tag for your suggestion')
        .setAutocomplete(true)
        .setRequired(false),
    ),

  async autocomplete(interaction) {
    if (!interaction.inGuild() || !interaction.guild) {
      await interaction.respond([]).catch(() => {});
      return;
    }

    const forumChannelId = resolveSuggestForumChannelId();
    if (!forumChannelId) {
      await interaction.respond([]).catch(() => {});
      return;
    }

    const forumChannel = await resolveForumChannel(interaction, forumChannelId);
    if (!forumChannel || forumChannel.type !== ChannelType.GuildForum) {
      await interaction.respond([]).catch(() => {});
      return;
    }

    const botMember =
      interaction.guild.members.me ?? (await interaction.guild.members.fetchMe().catch(() => null));
    if (!botMember) {
      await interaction.respond([]).catch(() => {});
      return;
    }

    const canUseModTag =
      interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ||
      interaction.memberPermissions?.has(PermissionFlagsBits.ManageThreads);

    const focusedValue = interaction.options.getFocused().trim().toLowerCase();
    const availableTags = forumChannel.availableTags ?? [];

    const choices = availableTags
      .filter(tag => !tag.moderated || canUseModTag)
      .filter(tag => !focusedValue || tag.name.toLowerCase().includes(focusedValue))
      .slice(0, 25)
      .map(tag => ({
        name: tag.moderated ? `${tag.name} (Mod Tag)` : tag.name,
        value: tag.id,
      }));

    await interaction.respond(choices).catch(() => {});
  },

  async execute(interaction) {
    if (!interaction.inGuild() || !interaction.guild) {
      await interaction.reply({
        content: '❌ This command can only be used inside a server.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const forumChannelId = resolveSuggestForumChannelId();
    if (!forumChannelId) {
      await interaction.reply({
        content: '❌ Suggestions are not configured yet (`SUGGEST_FORUM_CHANNEL_ID` is missing).',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const title = interaction.options.getString('title', true).trim();
    const description = interaction.options.getString('description', true).trim();
    const selectedTagId = interaction.options.getString('tag')?.trim() || null;

    if (!title || !description) {
      await interaction.reply({
        content: '❌ Both a suggestion title and description are required.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    try {
      const forumChannel = await resolveForumChannel(interaction, forumChannelId);

      if (!forumChannel || forumChannel.type !== ChannelType.GuildForum) {
        await interaction.editReply({
          content: '❌ The configured `SUGGEST_FORUM_CHANNEL_ID` is not a valid Forum channel in this server.',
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

      const availableTags = forumChannel.availableTags ?? [];
      let chosenTag = null;

      if (selectedTagId) {
        chosenTag = availableTags.find(tag => tag.id === selectedTagId) ?? null;
        if (!chosenTag) {
          await interaction.editReply({
            content: '❌ That forum tag does not exist in the suggestions forum. Please pick a tag from autocomplete.',
          });
          return;
        }

        const canUseModTag =
          interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ||
          interaction.memberPermissions?.has(PermissionFlagsBits.ManageThreads);

        if (chosenTag.moderated && !canUseModTag) {
          await interaction.editReply({
            content: `❌ The \`${chosenTag.name}\` tag is moderator-only and cannot be selected for regular suggestions.`,
          });
          return;
        }
      }

      const suggestionEmbed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle(`💡 ${title}`)
        .setDescription(description)
        .addFields(
          {
            name: 'Suggested By',
            value: `<@${interaction.user.id}> (\`${interaction.user.tag}\`)`,
            inline: true,
          },
          {
            name: 'Source Channel',
            value: interaction.channel ? `<#${interaction.channel.id}>` : 'Unknown',
            inline: true,
          },
          ...(chosenTag
            ? [
                {
                  name: 'Tag',
                  value: `\`${chosenTag.name}\``,
                  inline: true,
                },
              ]
            : []),
        )
        .setFooter({ text: `Author ID: ${interaction.user.id}` })
        .setTimestamp();

      const appliedTags = [];
      if (chosenTag) {
        appliedTags.push(chosenTag.id);
      } else if (forumChannel.flags?.has('RequireTag') && availableTags.length > 0) {
        const unmoderatedTag = availableTags.find(tag => !tag.moderated);
        if (unmoderatedTag) {
          appliedTags.push(unmoderatedTag.id);
        }
      }

      const thread = await forumChannel.threads.create({
        name: title.slice(0, 100),
        message: {
          embeds: [suggestionEmbed],
        },
        appliedTags: appliedTags.length > 0 ? appliedTags : undefined,
        reason: `Suggestion submitted by ${interaction.user.tag} (${interaction.user.id})`,
      });

      await interaction.editReply({
        content: `✅ Your suggestion has been posted in <#${thread.id}>!`,
      });
    } catch (error) {
      console.error('[ERROR] Failed creating suggestion forum post:', error);
      await interaction.editReply({
        content: '❌ Could not create the suggestion forum post. Check channel settings and try again.',
      });
    }
  },
};