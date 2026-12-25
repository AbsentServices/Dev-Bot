const { Events, MessageFlags } = require('discord.js');

const DEFAULT_WARN_MS = 2200;
const DEFAULT_TIMEOUT_MS = 2900;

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

function attachInteractionDebugWrapper(client, options = {}) {
  const warnAfterMs = options.warnAfterMs ?? DEFAULT_WARN_MS;
  const timeoutAfterMs = options.timeoutAfterMs ?? DEFAULT_TIMEOUT_MS;
  let counter = 0;

  if (!client.__debugProcessHooksInstalled) {
    client.__debugProcessHooksInstalled = true;

    process.on('unhandledRejection', reason => {
      console.error('[DEBUG][UNHANDLED_REJECTION]', reason);
    });

    process.on('uncaughtException', err => {
      console.error('[DEBUG][UNCAUGHT_EXCEPTION]', err);
    });
  }

  client.on(Events.InteractionCreate, async interaction => {
    const reqId = `req_${++counter}_${Date.now().toString(36)}`;
    const startedAt = performance.now();
    const target = formatInteractionTarget(interaction);
    const guildId = interaction.guildId ?? 'DM';
    const userId = interaction.user?.id ?? 'unknown';

    console.log(`[DEBUG][${reqId}] START ${target} guild=${guildId} user=${userId}`);

    if (!interaction.isChatInputCommand()) {
      console.log(`[DEBUG][${reqId}] SKIP non-chat-input interaction`);
      return;
    }

    const command = interaction.client.commands?.get(interaction.commandName);
    if (!command) {
      console.warn(`[DEBUG][${reqId}] MISS no command registered for /${interaction.commandName}`);
      if (!interaction.replied && !interaction.deferred) {
        await interaction
          .reply({ content: 'Command is not registered on this bot instance.', flags: MessageFlags.Ephemeral })
          .catch(err => console.error(`[DEBUG][${reqId}] MISS_REPLY_FAIL`, err));
      }
      return;
    }

    let settled = false;

    const warnTimer = setTimeout(() => {
      if (!settled) {
        console.warn(
          `[DEBUG][${reqId}] SLOW /${interaction.commandName} exceeded ${warnAfterMs}ms (replied=${interaction.replied}, deferred=${interaction.deferred})`,
        );
      }
    }, warnAfterMs);

    const timeoutTimer = setTimeout(() => {
      if (!settled && !interaction.replied && !interaction.deferred) {
        console.error(
          `[DEBUG][${reqId}] TIMEOUT_RISK /${interaction.commandName} still unacknowledged at ${timeoutAfterMs}ms`,
        );
      }
    }, timeoutAfterMs);

    const cleanup = () => {
      settled = true;
      clearTimeout(warnTimer);
      clearTimeout(timeoutTimer);
    };

    try {
      await command.execute(interaction);
      cleanup();

      const elapsedMs = (performance.now() - startedAt).toFixed(1);
      console.log(
        `[DEBUG][${reqId}] OK /${interaction.commandName} in ${elapsedMs}ms (replied=${interaction.replied}, deferred=${interaction.deferred})`,
      );

      if (!interaction.replied && !interaction.deferred) {
        console.warn(
          `[DEBUG][${reqId}] SILENT_FINISH /${interaction.commandName} resolved without replying or deferring`,
        );
      }
    } catch (error) {
      cleanup();
      const elapsedMs = (performance.now() - startedAt).toFixed(1);
      console.error(`[DEBUG][${reqId}] FAIL /${interaction.commandName} in ${elapsedMs}ms:`, error);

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
    }
  });
}

module.exports = { attachInteractionDebugWrapper };
