const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');

const DEFAULT_REPO = 'AbsentServices/Dev-Bot';

function parseRepoSlug(rawInput) {
  if (!rawInput || !rawInput.trim()) {
    return DEFAULT_REPO;
  }

  const trimmed = rawInput.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '');
  const parts = trimmed.split('/').filter(Boolean);

  if (parts.length !== 2) {
    return null;
  }

  const [owner, repo] = parts;
  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) {
    return null;
  }

  return `${owner}/${repo}`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('github')
    .setDescription('Fetches repository stats from the GitHub API')
    .addStringOption(option =>
      option
        .setName('repo')
        .setDescription('Repository in owner/repo format (defaults to AbsentServices/Dev-Bot)')
        .setRequired(false),
    ),
  async execute(interaction) {
    const rawRepo = interaction.options.getString('repo');
    const repoSlug = parseRepoSlug(rawRepo);

    if (!repoSlug) {
      await interaction.reply({
        content: '❌ Please provide a valid repository in `owner/repo` format (for example, `AbsentServices/Dev-Bot`).',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await interaction.deferReply();

    try {
      const headers = {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Dev-Bot-Discord',
      };

      if (process.env.GITHUB_TOKEN && process.env.GITHUB_TOKEN.trim()) {
        headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN.trim()}`;
      }

      const response = await fetch(`https://api.github.com/repos/${repoSlug}`, { headers });

      if (response.status === 404) {
        await interaction.editReply({
          content: `❌ Repository \`${repoSlug}\` was not found or is private.`,
        });
        return;
      }

      if (response.status === 403) {
        await interaction.editReply({
          content: '⚠️ GitHub API rate limit reached or access denied. Try again shortly or set `GITHUB_TOKEN` in your environment.',
        });
        return;
      }

      if (!response.ok) {
        await interaction.editReply({
          content: `❌ GitHub API returned HTTP \`${response.status}\` for \`${repoSlug}\`.`,
        });
        return;
      }

      const repo = await response.json();
      const updatedUnix = repo.updated_at ? Math.floor(Date.parse(repo.updated_at) / 1000) : null;
      const licenseName = repo.license && repo.license.spdx_id && repo.license.spdx_id !== 'NOASSERTION'
        ? repo.license.spdx_id
        : (repo.license && repo.license.name) || 'None';

      const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle(`🐙 ${repo.full_name}`)
        .setURL(repo.html_url)
        .setDescription(repo.description || 'No description provided.')
        .addFields(
          {
            name: 'Stars',
            value: `\`${Number(repo.stargazers_count ?? 0).toLocaleString()}\``,
            inline: true,
          },
          {
            name: 'Forks',
            value: `\`${Number(repo.forks_count ?? 0).toLocaleString()}\``,
            inline: true,
          },
          {
            name: 'Open Issues',
            value: `\`${Number(repo.open_issues_count ?? 0).toLocaleString()}\``,
            inline: true,
          },
          {
            name: 'Primary Language',
            value: `\`${repo.language || 'N/A'}\``,
            inline: true,
          },
          {
            name: 'Default Branch',
            value: `\`${repo.default_branch || 'main'}\``,
            inline: true,
          },
          {
            name: 'License',
            value: `\`${licenseName}\``,
            inline: true,
          },
          {
            name: 'Last Push / Update',
            value: updatedUnix ? `<t:${updatedUnix}:R>` : 'Unknown',
            inline: true,
          },
        )
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      console.error(`[ERROR] Failed fetching GitHub repo "${repoSlug}":`, error);
      await interaction.editReply({
        content: '❌ Could not reach the GitHub API. Please try again later.',
      });
    }
  },
};