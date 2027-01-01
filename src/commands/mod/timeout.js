const {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');

const DURATION_CHOICES = [
  { name: 'Remove Timeout (Off)', value: 0 },
  { name: '1 Minute', value: 60 * 1000 },
  { name: '10 Minutes', value: 10 * 60 * 1000 },
  { name: '1 Hour', value: 60 * 60 * 1000 },
  { name: '6 Hours', value: 6 * 60 * 60 * 1000 },
  { name: '1 Day', value: 24 * 60 * 60 * 1000 },
  { name: '7 Days', value: 7 * 24 * 60 * 60 * 1000 },
];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Times out a member for a set duration or removes an active timeout')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setDMPermission(false)
    .addUserOption(option =>
      option
        .setName('target')
        .setDescription('Member to time out')
        .setRequired(true),
    )
    .addIntegerOption(option =>
      option
        .setName('duration')
        .setDescription('Timeout duration (choose Remove Timeout to clear)')
        .addChoices(...DURATION_CHOICES)
        .setRequired(true),
    )
    .addStringOption(option =>
      option
        .setName('reason')
        .setDescription('Reason for audit log')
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

    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ModerateMembers)) {
      await interaction.reply({
        content: '❌ You need `Timeout Members` (`ModerateMembers`) permission to use `/timeout`.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const targetUser = interaction.options.getUser('target', true);
    const durationMs = interaction.options.getInteger('duration', true);
    const reason =
      interaction.options.getString('reason')?.trim() ||
      `Actioned by ${interaction.user.tag}`;

    if (targetUser.id === interaction.user.id) {
      await interaction.reply({
        content: '❌ You cannot time out yourself.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const targetMember = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
    if (!targetMember) {
      await interaction.reply({
        content: '❌ Could not find that member in this server.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (!targetMember.moderatable) {
      await interaction.reply({
        content: '❌ I cannot time out that member due to role hierarchy or server ownership.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (
      interaction.member.id !== interaction.guild.ownerId &&
      targetMember.roles.highest.position >= interaction.member.roles.highest.position
    ) {
      await interaction.reply({
        content: '❌ You cannot moderate a member with an equal or higher role than yours.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const choiceLabel =
      DURATION_CHOICES.find(choice => choice.value === durationMs)?.name ?? `${durationMs}ms`;

    try {
      await targetMember.timeout(durationMs === 0 ? null : durationMs, reason);

      const embed = new EmbedBuilder()
        .setColor(durationMs === 0 ? 0x57f287 : 0xfee75c)
        .setTitle(durationMs === 0 ? '🔊 Timeout Removed' : '🔇 Member Timed Out')
        .addFields(
          { name: 'Member', value: `<@${targetMember.id}> (\`${targetMember.user.tag}\`)`, inline: true },
          { name: 'Duration', value: `\`${choiceLabel}\``, inline: true },
          { name: 'Moderator', value: `${interaction.user.tag}`, inline: true },
          { name: 'Reason', value: reason, inline: false },
        )
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    } catch (error) {
      console.error('[ERROR] Failed updating member timeout:', error);
      await interaction.reply({
        content: '❌ Failed to update timeout for that member. Check my role position and permissions.',
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};