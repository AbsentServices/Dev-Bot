const {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('userinfo')
    .setDescription('Displays moderation-relevant account and role details for a member')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setDMPermission(false)
    .addUserOption(option =>
      option
        .setName('target')
        .setDescription('Member to inspect (defaults to yourself)')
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

    const targetUser = interaction.options.getUser('target') ?? interaction.user;
    const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);

    if (!member) {
      await interaction.reply({
        content: '❌ That user is not currently a member of this server.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const createdUnix = Math.floor(member.user.createdTimestamp / 1000);
    const joinedUnix = member.joinedTimestamp ? Math.floor(member.joinedTimestamp / 1000) : null;
    const roles = member.roles.cache
      .filter(role => role.id !== interaction.guild.id)
      .sort((a, b) => b.position - a.position)
      .map(role => `<@&${role.id}>`);

    const timeoutUntil = member.communicationDisabledUntilTimestamp;
    const isTimedOut = timeoutUntil && timeoutUntil > Date.now();

    const embed = new EmbedBuilder()
      .setColor(isTimedOut ? 0xed4245 : 0x5865f2)
      .setTitle(`🪪 Member Profile — ${member.user.tag}`)
      .setThumbnail(member.displayAvatarURL({ size: 256 }))
      .addFields(
        { name: 'User ID', value: `\`${member.id}\``, inline: true },
        { name: 'Nickname', value: member.nickname ? `\`${member.nickname}\`` : 'None', inline: true },
        {
          name: 'Timeout Status',
          value: isTimedOut ? `Active until <t:${Math.floor(timeoutUntil / 1000)}:R>` : 'None',
          inline: true,
        },
        {
          name: 'Account Created',
          value: `<t:${createdUnix}:D> (<t:${createdUnix}:R>)`,
          inline: true,
        },
        {
          name: 'Joined Server',
          value: joinedUnix ? `<t:${joinedUnix}:D> (<t:${joinedUnix}:R>)` : 'Unknown',
          inline: true,
        },
        {
          name: `Roles (${roles.length})`,
          value: roles.length > 0 ? roles.slice(0, 20).join(' ') : 'No assigned roles',
          inline: false,
        },
      )
      .setTimestamp();

    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};