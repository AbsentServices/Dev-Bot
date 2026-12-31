const path = require('node:path');

const COMMANDS_DIR = path.resolve(__dirname, '..', 'commands');
const KNOWN_FOLDERS = ['public', 'mod', 'admin', 'dev'];

function getCommandFolder(filePath) {
  if (!filePath) return null;
  const relative = path.relative(COMMANDS_DIR, path.resolve(filePath));
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    return null;
  }
  const [topFolder] = relative.split(path.sep);
  return topFolder && topFolder !== relative ? topFolder : null;
}

function isCommandFolderEnabled(command, enabledFolders = {}) {
  const folder = getCommandFolder(command?.filePath);
  if (!folder) {
    return true;
  }
  if (Object.prototype.hasOwnProperty.call(enabledFolders, folder)) {
    return Boolean(enabledFolders[folder]);
  }
  return true;
}

function evaluateCommandExecution(interaction, client) {
  const commandName = interaction.commandName;
  const command = client.commands?.get(commandName);

  if (!command) {
    return {
      allowed: false,
      reason: 'missing',
      folder: null,
      message: `\`/${commandName}\` is currently disabled or unavailable.`,
    };
  }

  const enabledFolders =
    client.config?.enabledFolders || client.dashboardConfig?.enabledFolders || {};
  const folder = getCommandFolder(command.filePath);

  if (folder && KNOWN_FOLDERS.includes(folder) && !isCommandFolderEnabled(command, enabledFolders)) {
    return {
      allowed: false,
      reason: 'folder-disabled',
      folder,
      message: `Commands in \`${folder}/\` are currently disabled from the dashboard.`,
    };
  }

  return { allowed: true, reason: 'ok', folder, command };
}

module.exports = {
  COMMANDS_DIR,
  KNOWN_FOLDERS,
  getCommandFolder,
  isCommandFolderEnabled,
  evaluateCommandExecution,
};