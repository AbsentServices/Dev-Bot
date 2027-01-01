const {
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Sends an official rule warning to a member and logs a mod notice')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setDMPermission(false)
    .addUserOption(option =>
      option
        .setName('target')
        .setDescription('Member to warn')
        .setRequired(true),
    )
    .addStringOption(option =>
      option
        .setName('reason')
        .setDescription('Rule violated or reason for warning')
        .setMaxLength(1000)
        .setRequired(true),
    ),
  async execute(interaction) {
    if (!interaction.inGuild() || !interaction.guild) {
      await interaction.reply({
        content: '❌ This command can only be used inside a server.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const targetUser = interaction.options.getUser('target', true);
    const reason = interaction.options.getString('reason', true).trim();

    if (targetUser.bot) {
      await interaction.reply({
        content: '❌ You cannot warn a bot account.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const dmEmbed = new EmbedBuilder()
      .setColor(0xfee75c)
      .setTitle(`⚠️ Warning from ${interaction.guild.name}`)
      .setDescription('You have received an official moderation warning from server staff.')
      .addFields(
        { name: 'Reason', value: reason, inline: false },
        { name: 'Moderator', value: `${interaction.user.tag}`, inline: true },
      )
      .setTimestamp();

    let dmDelivered = true;
    try {
      await targetUser.send({ embeds: [dmEmbed] });
    } catch {
      dmDelivered = false;
    }

    const logEmbed = new EmbedBuilder()
      .setColor(0xfee75c)
      .setTitle('⚠️ Member Warned')
      .addFields(
        { name: 'Member', value: `<@${targetUser.id}> (\`${targetUser.tag}\`)`, inline: true },
        { name: 'Moderator', value: `${interaction.user.tag}`, inline: true },
        { name: 'DM Status', value: dmDelivered ? 'Delivered' : 'Failed (DMs closed)', inline: true },
        { name: 'Reason', value: reason, inline: false },
      )
      .setTimestamp();

    await interaction.reply({ embeds: [logEmbed] });
  },
};