const {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('triage')
    .setDescription('Adds or removes a helper/triage role on a member')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addSubcommand(sub =>
      sub
        .setName('assign')
        .setDescription('Assign a helper/triage role to a member')
        .addUserOption(o => o.setName('member').setDescription('Target member').setRequired(true))
        .addRoleOption(o => o.setName('role').setDescription('Helper role to assign').setRequired(true)),
    )
    .addSubcommand(sub =>
      sub
        .setName('remove')
        .setDescription('Remove a helper/triage role from a member')
        .addUserOption(o => o.setName('member').setDescription('Target member').setRequired(true))
        .addRoleOption(o => o.setName('role').setDescription('Helper role to remove').setRequired(true)),
    ),
  async execute(interaction) {
    if (!interaction.inGuild() || !interaction.guild) {
      await interaction.reply({ content: '❌ Server-only command.', flags: MessageFlags.Ephemeral });
      return;
    }

    const subcommand = interaction.options.getSubcommand(true);
    const targetUser = interaction.options.getUser('member', true);
    const role = interaction.options.getRole('role', true);

    const member = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
    if (!member) {
      await interaction.reply({ content: '❌ Member not found in this server.', flags: MessageFlags.Ephemeral });
      return;
    }

    const botMember =
      interaction.guild.members.me ?? (await interaction.guild.members.fetchMe().catch(() => null));
    if (!botMember || role.position >= botMember.roles.highest.position || role.managed) {
      await interaction.reply({
        content: '❌ I cannot manage that role due to hierarchy or integration limits.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    try {
      if (subcommand === 'assign') {
        await member.roles.add(role, `Triage assigned by ${interaction.user.tag}`);
      } else {
        await member.roles.remove(role, `Triage removed by ${interaction.user.tag}`);
      }

      const embed = new EmbedBuilder()
        .setColor(subcommand === 'assign' ? 0x57f287 : 0xfee75c)
        .setTitle(subcommand === 'assign' ? '🏷️ Helper Role Assigned' : '🏷️ Helper Role Removed')
        .addFields(
          { name: 'Member', value: `<@${member.id}>`, inline: true },
          { name: 'Role', value: `<@&${role.id}>`, inline: true },
          { name: 'By', value: `${interaction.user.tag}`, inline: true },
        )
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    } catch (error) {
      console.error('[ERROR] Failed updating triage role:', error);
      await interaction.reply({
        content: '❌ Failed to update role. Check `Manage Roles` permission and hierarchy.',
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};