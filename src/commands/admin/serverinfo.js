const {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
} = require('discord.js');

const VERIFICATION_LABELS = {
  0: 'None',
  1: 'Low',
  2: 'Medium',
  3: 'High',
  4: 'Very High',
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName('serverinfo')
    .setDescription('Displays detailed configuration and statistics for this server')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false),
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
        content: '❌ You need `Administrator` permission to use `/serverinfo`.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const guild = interaction.guild;
    const owner = await guild.fetchOwner().catch(() => null);
    const channels = guild.channels.cache;
    const textChannels = channels.filter(c => c.type === ChannelType.GuildText).size;
    const voiceChannels = channels.filter(c => c.type === ChannelType.GuildVoice).size;
    const createdUnix = Math.floor(guild.createdTimestamp / 1000);

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle(`🏰 ${guild.name}`)
      .setThumbnail(guild.iconURL({ size: 256 }))
      .addFields(
        {
          name: 'Server ID',
          value: `\`${guild.id}\``,
          inline: true,
        },
        {
          name: 'Owner',
          value: owner ? `<@${owner.id}> (\`${owner.user.tag}\`)` : `<@${guild.ownerId}>`,
          inline: true,
        },
        {
          name: 'Members',
          value: `\`${guild.memberCount.toLocaleString()}\``,
          inline: true,
        },
        {
          name: 'Channels',
          value: `Total: \`${channels.size}\` (Text: \`${textChannels}\`, Voice: \`${voiceChannels}\`)`,
          inline: true,
        },
        {
          name: 'Roles',
          value: `\`${guild.roles.cache.size}\``,
          inline: true,
        },
        {
          name: 'Boost Level',
          value: `Tier \`${guild.premiumTier}\` (\`${guild.premiumSubscriptionCount ?? 0}\` boosts)`,
          inline: true,
        },
        {
          name: 'Verification Level',
          value: `\`${VERIFICATION_LABELS[guild.verificationLevel] ?? guild.verificationLevel}\``,
          inline: true,
        },
        {
          name: 'Created',
          value: `<t:${createdUnix}:F> (<t:${createdUnix}:R>)`,
          inline: false,
        },
      )
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  },
};