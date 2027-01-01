const {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('solved')
    .setDescription('Marks the current support thread as solved and optionally locks/archives it')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageThreads)
    .setDMPermission(false)
    .addStringOption(option =>
      option
        .setName('summary')
        .setDescription('Short summary of the fix or solution')
        .setMaxLength(1000)
        .setRequired(false),
    )
    .addBooleanOption(option =>
      option
        .setName('lock')
        .setDescription('Lock and archive the thread after posting (default: true)')
        .setRequired(false),
    ),
  async execute(interaction) {
    if (!interaction.channel || !interaction.channel.isThread()) {
      await interaction.reply({
        content: '❌ Run `/solved` inside a support or forum thread.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const thread = interaction.channel;
    const summary =
      interaction.options.getString('summary')?.trim() ||
      'Marked as resolved by staff.';
    const shouldLock = interaction.options.getBoolean('lock') ?? true;

    await interaction.deferReply();

    try {
      const parent = thread.parent;
      const appliedTags = Array.isArray(thread.appliedTags) ? [...thread.appliedTags] : [];

      if (parent && Array.isArray(parent.availableTags)) {
        const solvedTag = parent.availableTags.find(tag =>
          /^(solved|resolved|fixed)$/i.test(tag.name.trim()),
        );
        if (solvedTag && !appliedTags.includes(solvedTag.id)) {
          if (solvedTag.moderated) {
            const me = interaction.guild.members.me;
            const perms = me ? parent.permissionsFor(me) : null;
            if (perms?.has(PermissionFlagsBits.ManageThreads)) {
              appliedTags.push(solvedTag.id);
            }
          } else {
            appliedTags.push(solvedTag.id);
          }
          await thread.setAppliedTags(appliedTags.slice(0, 5)).catch(() => {});
        }
      }

      const embed = new EmbedBuilder()
        .setColor(0x57f287)
        .setTitle('✅ Thread Marked as Solved')
        .setDescription(summary)
        .addFields(
          { name: 'Resolved By', value: `${interaction.user.tag}`, inline: true },
          { name: 'Locked / Archived', value: shouldLock ? 'Yes' : 'No', inline: true },
        )
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });

      if (shouldLock) {
        await thread.setLocked(true, `Solved by ${interaction.user.tag}`).catch(() => {});
        await thread.setArchived(true, `Solved by ${interaction.user.tag}`).catch(() => {});
      }
    } catch (error) {
      console.error('[ERROR] Failed marking thread as solved:', error);
      await interaction.editReply({
        content: '❌ Could not update this thread. Check my `Manage Threads` permission.',
      });
    }
  },
};