const { Events, MessageFlags } = require('discord.js');
const { evaluateCommandExecution } = require('../utils/commandFolderGuard');
const { hasRequiredFolderPermissions } = require('../utils/checkCommandPermission');

const WARN_AFTER_MS = 2200;
const TIMEOUT_AFTER_MS = 2900;

let counter = 0;

function formatInteractionTarget(interaction) {
  if (interaction.isChatInputCommand()) {
    const opts = interaction.options?.data?.map(o => `${o.name}:${o.value ?? '[sub]'}`).join(' ') || '';
    return `/${interaction.commandName}${opts ? ` (${opts})` : ''}`;
  }
  if (interaction.isAutocomplete()) return `autocomplete:/${interaction.commandName}`;
  if (interaction.isButton()) return `button:${interaction.customId}`;
  if (interaction.isAnySelectMenu()) return `select:${interaction.customId}`;
  if (interaction.isModalSubmit()) return `modal:${interaction.customId}`;
  return `type:${interaction.type}`;
}

async function handleAutocomplete(interaction, reqId) {
  const command = interaction.client.commands?.get(interaction.commandName);

  if (!command || typeof command.autocomplete !== 'function') {
    await interaction.respond([]).catch(() => {});
    return;
  }

  try {
    await command.autocomplete(interaction);
  } catch (error) {
    console.error(`[DEBUG][${reqId}] AUTOCOMPLETE_FAIL /${interaction.commandName}:`, error);
    await interaction.respond([]).catch(() => {});
  }
}

async function deny(interaction, reqId, logLabel, content) {
  console.warn(`[DEBUG][${reqId}] ${logLabel} /${interaction.commandName}`);
  await interaction
    .reply({ content, flags: MessageFlags.Ephemeral })
    .catch(err => console.error(`[DEBUG][${reqId}] DENY_REPLY_FAIL`, err));
}

async function handleChatInput(interaction, reqId) {
  const command = interaction.client.commands?.get(interaction.commandName);
  if (!command) {
    console.warn(`[DEBUG][${reqId}] MISS no command registered for /${interaction.commandName}`);
    await interaction
      .reply({ content: 'Command is not registered on this bot instance.', flags: MessageFlags.Ephemeral })
      .catch(err => console.error(`[DEBUG][${reqId}] MISS_REPLY_FAIL`, err));
    return;
  }

  const folderCheck = evaluateCommandExecution(interaction, interaction.client);
  if (!folderCheck.allowed) {
    return deny(interaction, reqId, `BLOCKED ${folderCheck.reason}`, folderCheck.message);
  }

  const permissionCheck = hasRequiredFolderPermissions(interaction, command);
  if (!permissionCheck.allowed) {
    return deny(interaction, reqId, 'DENIED', permissionCheck.reason);
  }

  const startedAt = performance.now();
  const elapsed = () => (performance.now() - startedAt).toFixed(1);

  const warnTimer = setTimeout(() => {
    console.warn(
      `[DEBUG][${reqId}] SLOW /${interaction.commandName} exceeded ${WARN_AFTER_MS}ms (replied=${interaction.replied}, deferred=${interaction.deferred})`,
    );
  }, WARN_AFTER_MS);

  const timeoutTimer = setTimeout(() => {
    if (!interaction.replied && !interaction.deferred) {
      console.error(
        `[DEBUG][${reqId}] TIMEOUT_RISK /${interaction.commandName} still unacknowledged at ${TIMEOUT_AFTER_MS}ms`,
      );
    }
  }, TIMEOUT_AFTER_MS);

  try {
    await command.execute(interaction);
    console.log(
      `[DEBUG][${reqId}] OK /${interaction.commandName} in ${elapsed()}ms (replied=${interaction.replied}, deferred=${interaction.deferred})`,
    );

    if (!interaction.replied && !interaction.deferred) {
      console.warn(
        `[DEBUG][${reqId}] SILENT_FINISH /${interaction.commandName} resolved without replying or deferring`,
      );
    }
  } catch (error) {
    console.error(`[DEBUG][${reqId}] FAIL /${interaction.commandName} in ${elapsed()}ms:`, error);

    const errorPayload = {
      content: `Command failed (\`${reqId}\`). Check bot logs for details.`,
      flags: MessageFlags.Ephemeral,
    };

    try {
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(errorPayload);
      } else {
        await interaction.reply(errorPayload);
      }
    } catch (replyErr) {
      console.error(`[DEBUG][${reqId}] ERROR_REPLY_FAIL`, replyErr);
    }
  } finally {
    clearTimeout(warnTimer);
    clearTimeout(timeoutTimer);
  }
}

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction) {
    const reqId = `req_${++counter}_${Date.now().toString(36)}`;
    const guildId = interaction.guildId ?? 'DM';
    const userId = interaction.user?.id ?? 'unknown';

    console.log(
      `[DEBUG][${reqId}] START ${formatInteractionTarget(interaction)} guild=${guildId} user=${userId}`,
    );

    if (interaction.isAutocomplete()) {
      await handleAutocomplete(interaction, reqId);
    } else if (interaction.isChatInputCommand()) {
      await handleChatInput(interaction, reqId);
    } else {
      console.log(`[DEBUG][${reqId}] SKIP unsupported interaction`);
    }
  },
};
