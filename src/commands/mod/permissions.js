const {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');

const MOD_GATE_PERMISSIONS = [
  PermissionFlagsBits.ModerateMembers,
  PermissionFlagsBits.ManageMessages,
  PermissionFlagsBits.KickMembers,
  PermissionFlagsBits.BanMembers,
];

const KEY_PERMISSIONS = [
  ['ViewChannel', 'View Channel'],
  ['SendMessages', 'Send Messages'],
  ['EmbedLinks', 'Embed Links'],
  ['AttachFiles', 'Attach Files'],
  ['ReadMessageHistory', 'Read Message History'],
  ['UseApplicationCommands', 'Use Slash Commands'],
  ['ManageMessages', 'Manage Messages'],
  ['ManageChannels', 'Manage Channels'],
  ['ManageRoles', 'Manage Roles'],
  ['KickMembers', 'Kick Members'],
  ['BanMembers', 'Ban Members'],
  ['ModerateMembers', 'Timeout Members'],
  ['Administrator', 'Administrator'],
];

function isModOrAdmin(memberPermissions) {
  if (!memberPermissions) return false;
  if (memberPermissions.has(PermissionFlagsBits.Administrator)) return true;
  return MOD_GATE_PERMISSIONS.some(flag => memberPermissions.has(flag));
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('permissions')
    .setDescription('Inspects a member or Dev-Bot effective permissions in this channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setDMPermission(false)
    .addUserOption(option =>
      option
        .setName('target')
        .setDescription('Member to check (defaults to Dev-Bot)')
        .setRequired(false),
    ),
  async execute(interaction) {
    if (!interaction.inGuild() || !interaction.channel) {
      await interaction.reply({
        content: '❌ This command can only be used inside a server channel.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (!isModOrAdmin(interaction.memberPermissions)) {
      await interaction.reply({
        content: '❌ You need moderator permissions (Timeout, Manage Messages, Kick, or Ban) to use `/permissions`.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const targetUser = interaction.options.getUser('target') ?? interaction.client.user;
    const member =
      interaction.options.getMember('target') ??
      (targetUser.id === interaction.client.user.id
        ? interaction.guild.members.me ?? await interaction.guild.members.fetchMe()
        : await interaction.guild.members.fetch(targetUser.id).catch(() => null));

    if (!member) {
      await interaction.reply({
        content: '❌ Could not find that member in this server.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const perms = interaction.channel.permissionsFor(member);
    if (!perms) {
      await interaction.reply({
        content: '❌ Unable to resolve permissions for this channel.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const allowed = [];
    const missing = [];

    for (const [flagKey, label] of KEY_PERMISSIONS) {
      const flag = PermissionFlagsBits[flagKey];
      if (!flag) continue;
      if (perms.has(flag)) {
        allowed.push(`• \`${label}\``);
      } else {
        missing.push(`• \`${label}\``);
      }
    }

    const isAdmin = perms.has(PermissionFlagsBits.Administrator);
    const embed = new EmbedBuilder()
      .setColor(isAdmin ? 0x57f287 : 0x5865f2)
      .setTitle('🔐 Channel Permission Check')
      .setDescription(
        `Target: **${member.user.tag}** (\`${member.id}\`)\nChannel: <#${interaction.channel.id}>`,
      )
      .addFields(
        {
          name: `Allowed (${allowed.length})`,
          value: allowed.length > 0 ? allowed.join('\n') : 'None of the tracked permissions',
          inline: true,
        },
        {
          name: `Missing (${missing.length})`,
          value: missing.length > 0 ? missing.join('\n') : 'None of the tracked permissions',
          inline: true,
        },
      )
      .setFooter({
        text: isAdmin
          ? 'Administrator flag grants all permissions across the server'
          : 'Computed from role hierarchy and channel permission overwrites',
      })
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  },
};