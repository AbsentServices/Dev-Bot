const { ChannelType, PermissionFlagsBits } = require('discord.js');

const SNOWFLAKE_REGEX = /^\d{17,20}$/;

function parseSnowflakeList(rawValue) {
  if (!rawValue || typeof rawValue !== 'string') {
    return { ids: [], invalid: [] };
  }

  const tokens = rawValue
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);

  const ids = [];
  const invalid = [];

  for (const token of tokens) {
    if (SNOWFLAKE_REGEX.test(token)) {
      if (!ids.includes(token)) ids.push(token);
    } else {
      invalid.push(token);
    }
  }

  return { ids, invalid };
}

function validateEnvConfig() {
  const errors = [];
  const warnings = [];

  const token = process.env.DISCORD_TOKEN?.trim();
  const clientId = process.env.CLIENT_ID?.trim();
  const guildId = process.env.GUILD_ID?.trim() || null;
  const bugForumChannelId = process.env.BUG_FORUM_CHANNEL_ID?.trim() || null;
  const suggestForumChannelId = process.env.SUGGEST_FORUM_CHANNEL_ID?.trim() || null;
  const devUserIdsRaw = process.env.DEV_USER_IDS?.trim() || '';

  if (!token) {
    errors.push('Missing required environment variable: DISCORD_TOKEN');
  }

  if (!clientId) {
    errors.push('Missing required environment variable: CLIENT_ID');
  } else if (!SNOWFLAKE_REGEX.test(clientId)) {
    errors.push(`Invalid CLIENT_ID format ("${clientId}"): expected a 17-20 digit Discord snowflake`);
  }

  if (guildId && !SNOWFLAKE_REGEX.test(guildId)) {
    warnings.push(`Invalid GUILD_ID format ("${guildId}"): guild-scoped slash command sync may fail`);
  }

  const { ids: devUserIds, invalid: invalidDevIds } = parseSnowflakeList(devUserIdsRaw);
  if (invalidDevIds.length > 0) {
    warnings.push(`Ignoring non-snowflake entries in DEV_USER_IDS: ${invalidDevIds.join(', ')}`);
  }
  if (devUserIdsRaw && devUserIds.length === 0) {
    warnings.push('DEV_USER_IDS was set but contained no valid Discord user IDs');
  }

  if (!bugForumChannelId) {
    warnings.push('BUG_FORUM_CHANNEL_ID is not set; /bug will be unavailable until configured');
  } else if (!SNOWFLAKE_REGEX.test(bugForumChannelId)) {
    warnings.push(`Invalid BUG_FORUM_CHANNEL_ID format ("${bugForumChannelId}")`);
  }

  if (!suggestForumChannelId) {
    warnings.push(
      bugForumChannelId
        ? 'SUGGEST_FORUM_CHANNEL_ID is not set; /suggest will fall back to BUG_FORUM_CHANNEL_ID if used'
        : 'SUGGEST_FORUM_CHANNEL_ID is not set; /suggest will be unavailable until configured',
    );
  } else if (!SNOWFLAKE_REGEX.test(suggestForumChannelId)) {
    warnings.push(`Invalid SUGGEST_FORUM_CHANNEL_ID format ("${suggestForumChannelId}")`);
  }

  for (const warning of warnings) {
    console.warn(`[WARN] Config check: ${warning}`);
  }

  if (errors.length > 0) {
    for (const error of errors) {
      console.error(`[ERROR] Config check: ${error}`);
    }
    throw new Error(`Startup environment validation failed with ${errors.length} error(s).`);
  }

  return {
    token,
    clientId,
    guildId,
    devUserIds,
    bugForumChannelId: bugForumChannelId && SNOWFLAKE_REGEX.test(bugForumChannelId) ? bugForumChannelId : null,
    suggestForumChannelId:
      suggestForumChannelId && SNOWFLAKE_REGEX.test(suggestForumChannelId) ? suggestForumChannelId : null,
  };
}

async function inspectForumChannel(client, label, channelId) {
  if (!channelId) return;

  const channel =
    client.channels.cache.get(channelId) ?? (await client.channels.fetch(channelId).catch(() => null));

  if (!channel) {
    console.warn(`[WARN] ${label} forum channel (${channelId}) could not be fetched or is not visible to the bot.`);
    return;
  }

  if (channel.type !== ChannelType.GuildForum) {
    console.warn(`[WARN] ${label} channel (${channelId}) is not a Forum channel (type=${channel.type}).`);
    return;
  }

  const guild = channel.guild;
  const botMember = guild
    ? guild.members.me ?? (await guild.members.fetchMe().catch(() => null))
    : null;
  const perms = botMember ? channel.permissionsFor(botMember) : null;

  const missingPerms = [];
  if (!perms?.has(PermissionFlagsBits.ViewChannel)) missingPerms.push('ViewChannel');
  if (!perms?.has(PermissionFlagsBits.SendMessages)) missingPerms.push('SendMessages');
  if (!perms?.has(PermissionFlagsBits.CreatePublicThreads)) missingPerms.push('CreatePublicThreads');

  if (missingPerms.length > 0) {
    console.warn(
      `[WARN] ${label} forum <#${channel.id}> (${channel.name}) is missing bot permissions: ${missingPerms.join(', ')}`,
    );
  } else {
    const tagCount = channel.availableTags?.length ?? 0;
    const requiresTag = Boolean(channel.flags?.has('RequireTag'));
    console.log(
      `[INFO] ${label} forum ready: #${channel.name} (${channel.id}) | tags=${tagCount} | requireTag=${requiresTag}`,
    );
  }
}

async function validateForumChannels(client, config) {
  await inspectForumChannel(client, 'Bug', config.bugForumChannelId);
  await inspectForumChannel(client, 'Suggest', config.suggestForumChannelId);
}

module.exports = {
  validateEnvConfig,
  validateForumChannels,
};