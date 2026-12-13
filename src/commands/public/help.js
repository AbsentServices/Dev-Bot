const path = require('node:path');
const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const CATEGORY_META = {
  public: {
    label: 'Public',
    emoji: '🌐',
    description: 'Available to server members',
    color: 0x57f287,
  },
  mod: {
    label: 'Mod',
    emoji: '🛡️',
    description: 'Moderator commands (Timeout, Manage Messages, Kick, Ban)',
    color: 0xfee75c,
  },
  admin: {
    label: 'Admin',
    emoji: '⚙️',
    description: 'Administrator commands',
    color: 0x5865f2,
  },
  dev: {
    label: 'Dev',
    emoji: '🛠️',
    description: 'Bot developer commands',
    color: 0xed4245,
  },
};

function resolveCategory(command) {
  if (command.category && CATEGORY_META[command.category.toLowerCase()]) {
    return command.category.toLowerCase();
  }

  if (command.filePath) {
    const normalized = command.filePath.toLowerCase().replace(/\\/g, '/');
    for (const key of Object.keys(CATEGORY_META)) {
      if (normalized.includes(`/commands/${key}/`)) {
        return key;
      }
      const folderName = path.basename(path.dirname(normalized));
      if (folderName === key) {
        return key;
      }
    }
  }

  return 'public';
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('Lists Dev-Bot commands grouped by category')
    .addStringOption(option =>
      option
        .setName('category')
        .setDescription('Filter commands by folder category')
        .addChoices(
          { name: 'Public', value: 'public' },
          { name: 'Mod', value: 'mod' },
          { name: 'Admin', value: 'admin' },
          { name: 'Dev', value: 'dev' },
        )
        .setRequired(false),
    ),
  async execute(interaction) {
    const selectedCategory = interaction.options.getString('category')?.toLowerCase() || null;
    const grouped = {
      public: [],
      mod: [],
      admin: [],
      dev: [],
    };

    const commands = interaction.client.commands ? [...interaction.client.commands.values()] : [];
    for (const command of commands) {
      if (!command?.data?.name) continue;
      const category = resolveCategory(command);
      grouped[category].push(command);
    }

    for (const key of Object.keys(grouped)) {
      grouped[key].sort((a, b) => a.data.name.localeCompare(b.data.name));
    }

    const categoriesToShow = selectedCategory ? [selectedCategory] : ['public', 'mod', 'admin', 'dev'];
    const activeMeta = selectedCategory ? CATEGORY_META[selectedCategory] : null;

    const embed = new EmbedBuilder()
      .setColor(activeMeta ? activeMeta.color : 0x5865f2)
      .setTitle(activeMeta ? `${activeMeta.emoji} ${activeMeta.label} Commands` : '📚 Dev-Bot Command Reference')
      .setDescription(
        activeMeta
          ? activeMeta.description
          : 'Commands grouped by folder (`public/`, `mod/`, `admin/`, `dev/`). Use `/help category:<name>` to filter.',
      )
      .setTimestamp();

    for (const key of categoriesToShow) {
      const meta = CATEGORY_META[key];
      const list = grouped[key];
      const value =
        list.length > 0
          ? list.map(cmd => `• \`/${cmd.data.name}\` — ${cmd.data.description}`).join('\n')
          : '*No commands loaded in this category.*';

      embed.addFields({
        name: `${meta.emoji} ${meta.label} (${list.length})`,
        value,
        inline: false,
      });
    }

    await interaction.reply({ embeds: [embed] });
  },
};