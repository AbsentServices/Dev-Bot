const fs = require('node:fs');
const path = require('node:path');
const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const { isBotDeveloper } = require('../../utils/checkCommandPermission');

function findCommandFile(dirPath, targetCommandName) {
  if (!fs.existsSync(dirPath)) {
    return null;
  }

  const entries = fs.readdirSync(dirPath, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      const found = findCommandFile(fullPath, targetCommandName);
      if (found) return found;
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      const cachedModule = require.cache[require.resolve(fullPath)];
      if (cachedModule && cachedModule.exports?.data?.name === targetCommandName) {
        return fullPath;
      }

      if (path.basename(entry.name, '.js').toLowerCase() === targetCommandName) {
        return fullPath;
      }
    }
  }

  return null;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('reload')
    .setDescription('Hot-reloads a slash command file without restarting Dev-Bot')
    .addStringOption(option =>
      option
        .setName('command')
        .setDescription('Slash command name or file name (e.g. ping, status, permissions)')
        .setRequired(true),
    ),
  async execute(interaction) {
    if (!isBotDeveloper(interaction.user?.id)) {
      await interaction.reply({
        content: '❌ This command is restricted to Dev-Bot developers.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const rawInput = interaction.options.getString('command', true).trim().toLowerCase();
    const commandName = rawInput.replace(/^\//, '').replace(/\.js$/i, '');

    if (!commandName) {
      await interaction.reply({
        content: '❌ Please specify a valid command name to reload.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const existingCommand = interaction.client.commands?.get(commandName);
    const commandsRoot = path.join(__dirname, '..');
    const resolvedPath = existingCommand?.filePath || findCommandFile(commandsRoot, commandName);

    if (!resolvedPath || !fs.existsSync(resolvedPath)) {
      await interaction.reply({
        content: `❌ Could not find a command file for \`/${commandName}\` under \`commands/\`.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const absolutePath = require.resolve(resolvedPath);

    try {
      delete require.cache[absolutePath];
      const freshCommand = require(absolutePath);

      if (!freshCommand.data || typeof freshCommand.execute !== 'function') {
        throw new Error('Reloaded module is missing "data" or "execute".');
      }

      freshCommand.filePath = absolutePath;
      interaction.client.commands.set(freshCommand.data.name, freshCommand);

      const relativePath = path.relative(path.join(__dirname, '..', '..'), absolutePath).replace(/\\/g, '/');
      const embed = new EmbedBuilder()
        .setColor(0x57f287)
        .setTitle('♻️ Command Hot-Reloaded')
        .addFields(
          {
            name: 'Command',
            value: `\`/${freshCommand.data.name}\``,
            inline: true,
          },
          {
            name: 'File',
            value: `\`${relativePath}\``,
            inline: true,
          },
        )
        .setTimestamp();

      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    } catch (error) {
      console.error(`[ERROR] Failed reloading command "${commandName}":`, error);
      await interaction.reply({
        content: `❌ Failed to reload \`/${commandName}\`: \`${error.message}\``,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};