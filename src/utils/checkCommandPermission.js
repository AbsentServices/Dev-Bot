const { PermissionFlagsBits } = require('discord.js');

const FOLDER_RULES = {
  admin: {
    label: 'Admin',
    requiredFlags: [PermissionFlagsBits.Administrator],
  },
  mod: {
    label: 'Mod',
    requiredFlags: [
      PermissionFlagsBits.ManageMessages,
      PermissionFlagsBits.KickMembers,
      PermissionFlagsBits.BanMembers,
      PermissionFlagsBits.ModerateMembers,
    ],
    requireAny: true,
  },
};

function getDevUserIds() {
  const raw = process.env.DEV_USER_IDS || process.env.DEV_ID || '';
  return raw
    .split(',')
    .map(id => id.trim())
    .filter(Boolean);
}

function isBotDeveloper(userId) {
  if (!userId) return false;
  const devIds = getDevUserIds();
  return devIds.includes(userId);
}

function getCommandCategory(filePath) {
  if (!filePath) return null;
  const normalized = filePath.toLowerCase().replace(/\\/g, '/');
  if (normalized.includes('/commands/admin/')) return 'admin';
  if (normalized.includes('/commands/mod/')) return 'mod';
  if (normalized.includes('/commands/dev/')) return 'dev';
  if (normalized.includes('/commands/public/')) return 'public';
  return null;
}

function hasRequiredFolderPermissions(interaction, command) {
  const category = getCommandCategory(command.filePath);

  if (category === 'dev') {
    const devIds = getDevUserIds();
    if (devIds.length === 0) {
      return {
        allowed: false,
        reason: '❌ Developer commands are disabled because `DEV_USER_IDS` is not configured.',
      };
    }

    if (!isBotDeveloper(interaction.user?.id)) {
      return {
        allowed: false,
        reason: '❌ This command is restricted to Dev-Bot developers.',
      };
    }

    return { allowed: true };
  }

  const rule = category ? FOLDER_RULES[category] : null;
  if (!rule) {
    return { allowed: true };
  }

  if (!interaction.inGuild() || !interaction.memberPermissions) {
    return {
      allowed: false,
      reason: `❌ \`${rule.label}\` commands can only be used inside a server.`,
    };
  }

  if (interaction.memberPermissions.has(PermissionFlagsBits.Administrator)) {
    return { allowed: true };
  }

  const hasAccess = rule.requireAny
    ? rule.requiredFlags.some(flag => interaction.memberPermissions.has(flag))
    : rule.requiredFlags.every(flag => interaction.memberPermissions.has(flag));

  if (!hasAccess) {
    return {
      allowed: false,
      reason: `❌ You do not have permission to use \`${rule.label}\` commands.`,
    };
  }

  return { allowed: true };
}

module.exports = {
  getDevUserIds,
  isBotDeveloper,
  getCommandCategory,
  hasRequiredFolderPermissions,
};