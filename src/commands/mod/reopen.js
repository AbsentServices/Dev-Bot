const {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('reopen')
    .setDescription('Unarchives and unlocks a closed support thread')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageThreads)
    .setDMPermission(false)
    .addStringOption(option =>
      option
        .setName('reason')
        .setDescription('Why the thread is being reopened')
        .setMaxLength(500)
        .setRequired(false),
    ),
  async execute(interaction) {
    if (!interaction.channel || !interaction.channel.isThread()) {
      await interaction.reply({
        content: '❌ Run `/reopen` inside a thread.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const thread = interaction.channel;
    const reason =
      interaction.options.getString('reason')?.trim() ||
      `Reopened by ${interaction.user.tag}`;

    try {
      if (thread.archived) {
        await thread.setArchived(false, reason);
      }
      if (thread.locked) {
        await thread.setLocked(false, reason);
      }

      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle('🔓 Thread Reopened')
        .addFields(
          { name: 'Moderator', value: `${interaction.user.tag}`, inline: true },
          { name: 'Reason', value: reason, inline: false },
        )
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    } catch (error) {
      console.error('[ERROR] Failed reopening thread:', error);
      await interaction.reply({
        content: '❌ Could not reopen this thread. Check my `Manage Threads` permission.',
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};