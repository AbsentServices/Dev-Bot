const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');

const ERROR_CODES = [
  // Discord REST / API error codes
  {
    code: '10003',
    category: 'Discord API',
    title: 'Unknown Channel',
    cause: 'The channel ID does not exist, was deleted, or the bot lacks access to see it.',
    fix: 'Verify the channel ID in `.env` or config, confirm the bot is in the guild, and check channel overrides.',
  },
  {
    code: '10007',
    category: 'Discord API',
    title: 'Unknown User',
    cause: 'The target user ID is invalid or does not exist on Discord.',
    fix: 'Confirm you passed a valid user snowflake ID rather than a role, channel, or message ID.',
  },
  {
    code: '10008',
    category: 'Discord API',
    title: 'Unknown Message',
    cause: 'The message was already deleted, is in a different channel, or never existed.',
    fix: 'Fetch the message in the same channel and handle `DiscordAPIError[10008]` gracefully.',
  },
  {
    code: '10013',
    category: 'Discord API',
    title: 'Unknown User / Guild Member',
    cause: 'The member left the server or the ID is not a member of the target guild.',
    fix: 'Re-fetch the member with `.catch(() => null)` before calling moderation or role methods.',
  },
  {
    code: '10062',
    category: 'Discord API',
    title: 'Unknown Interaction',
    cause: 'The interaction token expired (3s to reply/defer, or 15m after defer) or was already acknowledged.',
    fix: 'Call `deferReply()` early for slow tasks and guard against duplicate replies/follow-ups.',
  },
  {
    code: '40001',
    category: 'Discord API',
    title: 'Unauthorized',
    cause: 'The bot token is invalid, revoked, or missing proper auth headers.',
    fix: 'Rotate and update `DISCORD_TOKEN` in `.env`, then restart the bot.',
  },
  {
    code: '40060',
    category: 'Discord API',
    title: 'Interaction Already Acknowledged',
    cause: 'Code called `reply()` or `deferReply()` more than once on the same interaction.',
    fix: 'Check `interaction.replied || interaction.deferred` and use `editReply()` or `followUp()` after acknowledging.',
  },
  {
    code: '50001',
    category: 'Discord API',
    title: 'Missing Access',
    cause: 'The bot cannot view the target channel, guild, or thread (or lacks `applications.commands` scope on deploy).',
    fix: 'Grant `ViewChannel` on the channel/forum and re-invite with `bot` + `applications.commands` scopes.',
  },
  {
    code: '50007',
    category: 'Discord API',
    title: 'Cannot Send Messages to This User',
    cause: 'The target user has DMs disabled, blocked the bot, or shares no mutual guild.',
    fix: 'Wrap `user.send(...)` in `try/catch` and fall back to an in-channel or ephemeral notice.',
  },
  {
    code: '50013',
    category: 'Discord API',
    title: 'Missing Permissions',
    cause: 'The bot lacks a required permission or its highest role is below the target member/role.',
    fix: 'Check channel permission overwrites, bot role hierarchy, and `PermissionFlagsBits` guards.',
  },
  {
    code: '50035',
    category: 'Discord API',
    title: 'Invalid Form Body',
    cause: 'A payload field violated Discord limits (embed length, title > 100 chars, bad tag ID, > 25 choices).',
    fix: 'Clamp strings/arrays to Discord limits and validate forum tag IDs against `availableTags`.',
  },
  {
    code: '50074',
    category: 'Discord API',
    title: 'Cannot Reply Without Message Read Permission',
    cause: 'The bot lacks `ReadMessageHistory` in the channel where it is trying to reply.',
    fix: 'Enable `Read Message History` for the bot role in that channel.',
  },
  {
    code: '50083',
    category: 'Discord API',
    title: 'Thread Is Archived',
    cause: 'Attempted to send or modify a thread that is archived and not unarchived first.',
    fix: 'Unarchive the thread (`thread.setArchived(false)`) before posting or updating tags.',
  },

  // Gateway & Interaction close/error codes
  {
    code: '4004',
    category: 'Gateway',
    title: 'Authentication Failed',
    cause: 'The token sent during Gateway IDENTIFY is invalid.',
    fix: 'Verify `DISCORD_TOKEN` in `.env` has no extra quotes, whitespace, or stale secret.',
  },
  {
    code: '4013',
    category: 'Gateway',
    title: 'Invalid Intents',
    cause: 'Malformed intents bitfield passed to `Client`.',
    fix: 'Use `GatewayIntentBits` constants from `discord.js` v14.',
  },
  {
    code: '4014',
    category: 'Gateway',
    title: 'Disallowed Intents',
    cause: 'Requested a privileged intent (`MessageContent`, `GuildMembers`, `GuildPresences`) not enabled in the Dev Portal.',
    fix: 'Enable the intent in the Discord Developer Portal or remove it from `Client` intents.',
  },

  // Node.js & discord.js runtime codes
  {
    code: 'MODULE_NOT_FOUND',
    category: 'Node.js',
    title: 'Cannot Find Module',
    cause: 'A `require()` path is wrong, casing mismatches on Linux/CI, or `node_modules` is missing.',
    fix: 'Run `npm ci`, verify relative paths (`./utils/...`), and check exact filename casing.',
  },
  {
    code: 'ENOENT',
    category: 'Node.js',
    title: 'File or Directory Not Found',
    cause: 'Attempted to read/walk a path that does not exist in the current working directory.',
    fix: 'Guard with `fs.existsSync()` and build paths from `__dirname` or `path.join()`.',
  },
  {
    code: 'ERR_REQUIRE_ESM',
    category: 'Node.js',
    title: 'Require of ES Module Not Supported',
    cause: 'CommonJS `require()` loaded an ESM-only package or flat config file.',
    fix: 'Use a compatible CommonJS version, dynamic `import()`, or match the package export format.',
  },
  {
    code: 'UND_ERR_CONNECT_TIMEOUT',
    category: 'Runtime',
    title: 'Fetch / Undici Connect Timeout',
    cause: 'Outbound HTTPS request to Discord or GitHub timed out.',
    fix: 'Check network/firewall/VPN access, add `AbortSignal.timeout`, and retry transient failures.',
  },
];

function findErrorEntry(query) {
  const normalized = query.trim().toLowerCase();
  return (
    ERROR_CODES.find(item => item.code.toLowerCase() === normalized) ??
    ERROR_CODES.find(item => item.title.toLowerCase().includes(normalized)) ??
    null
  );
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('error')
    .setDescription('Looks up common Discord API, Gateway, and Node.js error codes')
    .addStringOption(option =>
      option
        .setName('code')
        .setDescription('Error code or keyword (e.g. 50013, 40060, MODULE_NOT_FOUND)')
        .setAutocomplete(true)
        .setRequired(true),
    ),

  async autocomplete(interaction) {
    const focused = interaction.options.getFocused().trim().toLowerCase();

    const matches = ERROR_CODES.filter(item => {
      if (!focused) return true;
      return (
        item.code.toLowerCase().includes(focused) ||
        item.title.toLowerCase().includes(focused) ||
        item.category.toLowerCase().includes(focused)
      );
    })
      .slice(0, 25)
      .map(item => ({
        name: `[${item.category}] ${item.code} — ${item.title}`.slice(0, 100),
        value: item.code,
      }));

    await interaction.respond(matches).catch(() => {});
  },

  async execute(interaction) {
    const query = interaction.options.getString('code', true);
    const entry = findErrorEntry(query);

    if (!entry) {
      const sampleCodes = ERROR_CODES.slice(0, 8)
        .map(item => `\`${item.code}\``)
        .join(', ');

      await interaction.reply({
        content: `❌ No error entry matched \`${query}\`. Try autocomplete or one of: ${sampleCodes}.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0xed4245)
      .setTitle(`🚨 ${entry.code} — ${entry.title}`)
      .addFields(
        { name: 'Category', value: `\`${entry.category}\``, inline: true },
        { name: 'Code', value: `\`${entry.code}\``, inline: true },
        { name: 'Likely Cause', value: entry.cause, inline: false },
        { name: 'Suggested Fix', value: entry.fix, inline: false },
      )
      .setFooter({ text: 'Dev-Bot Error Reference' })
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  },
};