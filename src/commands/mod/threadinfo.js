const {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('threadinfo')
    .setDescription('Shows metadata, tags, and lock/archive state for the current thread')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageThreads)
    .setDMPermission(false),
  async execute(interaction) {
    if (!interaction.channel || !interaction.channel.isThread()) {
      await interaction.reply({
        content: '❌ Run `/threadinfo` inside a thread.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const thread = interaction.channel;
    const parent = thread.parent;
    const availableTags = parent?.availableTags ?? [];
    const tagNames = (thread.appliedTags ?? [])
      .map(id => availableTags.find(tag => tag.id === id)?.name ?? id);

    const createdUnix = thread.createdTimestamp
      ? Math.floor(thread.createdTimestamp / 1000)
      : null;

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle(`🧵 Thread Info — ${thread.name}`)
      .addFields(
        { name: 'Thread ID', value: `\`${thread.id}\``, inline: true },
        { name: 'Starter', value: thread.ownerId ? `<@${thread.ownerId}>` : 'Unknown', inline: true },
        { name: 'Messages', value: `${thread.messageCount ?? 'N/A'}`, inline: true },
        { name: 'Archived', value: thread.archived ? 'Yes' : 'No', inline: true },
        { name: 'Locked', value: thread.locked ? 'Yes' : 'No', inline: true },
        {
          name: 'Created',
          value: createdUnix ? `<t:${createdUnix}:R>` : 'Unknown',
          inline: true,
        },
        {
          name: 'Tags',
          value: tagNames.length > 0 ? tagNames.map(n => `\`${n}\``).join(', ') : 'None',
          inline: false,
        },
      )
      .setTimestamp();

    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};