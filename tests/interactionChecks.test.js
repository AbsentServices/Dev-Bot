const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const interactionCreate = require('../src/events/interactionCreate');

const COMMANDS_DIR = path.join(__dirname, '..', 'src', 'commands');

function commandPath(folder, name) {
  return path.join(COMMANDS_DIR, folder, `${name}.js`);
}

function makeCommand(folder, name, execute) {
  return {
    filePath: commandPath(folder, name),
    execute: execute || (async () => {}),
  };
}

function makeInteraction(commandName, options = {}) {
  const calls = { reply: [], followUp: [] };
  const interaction = {
    commandName,
    guildId: options.guildId === undefined ? '123456789012345678' : options.guildId,
    user: { id: options.userId || '111111111111111111' },
    options: { data: [] },
    inGuild: () => options.inGuild !== false,
    memberPermissions: options.permissions || null,
    replied: false,
    deferred: false,
    reply: async payload => {
      calls.reply.push(payload);
      interaction.replied = true;
    },
    followUp: async payload => {
      calls.followUp.push(payload);
    },
    calls,
  };
  interaction.isChatInputCommand = () => true;
  interaction.isAutocomplete = () => false;
  return interaction;
}

function makeClient(commands, enabledFolders = {}) {
  return {
    commands: new Map(commands.map(cmd => [cmd.name, cmd])),
    config: { enabledFolders },
  };
}

function withCommand(name, command) {
  return { ...command, name };
}

function assertDenied(interaction, text, message) {
  assert.equal(interaction.calls.reply.length, 1);
  const reply = interaction.calls.reply[0];
  assert.ok(reply.content.includes(text), `expected "${reply.content}" to include "${text}"`);
  assert.equal(reply.flags, MessageFlags.Ephemeral);
  if (message) {
    assert.ok(reply.content.includes(message), `expected "${reply.content}" to include "${message}"`);
  }
}

const ALL_FOLDERS = { public: true, mod: true, admin: true, dev: true };
const ADMIN = { has: flag => flag === PermissionFlagsBits.Administrator };

describe('interaction folder and permission checks', () => {
  let originalDevUserIds;

  beforeEach(() => {
    originalDevUserIds = process.env.DEV_USER_IDS;
    delete process.env.DEV_USER_IDS;
  });

  afterEach(() => {
    if (originalDevUserIds === undefined) delete process.env.DEV_USER_IDS;
    else process.env.DEV_USER_IDS = originalDevUserIds;
  });

  it('replies when the command is not registered', async () => {
    const interaction = makeInteraction('ghost');
    interaction.client = makeClient([]);

    await interactionCreate.execute(interaction);

    assertDenied(interaction, 'not registered', 'not registered');
  });

  it('blocks a command in a disabled folder even for an admin', async () => {
    let ran = false;
    const command = withCommand('announce', makeCommand('admin', 'announce', async () => { ran = true; }));
    const interaction = makeInteraction('announce', { permissions: ADMIN });
    interaction.client = makeClient([command], { ...ALL_FOLDERS, admin: false });

    await interactionCreate.execute(interaction);

    assert.equal(ran, false);
    assertDenied(interaction, 'disabled from the dashboard', '`admin/`');
  });

  it('allows an admin to run a command in an enabled admin folder', async () => {
    let ran = false;
    const command = withCommand('announce', makeCommand('admin', 'announce', async () => { ran = true; }));
    const interaction = makeInteraction('announce', { permissions: ADMIN });
    interaction.client = makeClient([command], ALL_FOLDERS);

    await interactionCreate.execute(interaction);

    assert.equal(ran, true);
    assert.equal(interaction.calls.reply.length, 0);
  });

  it('blocks an admin folder command when the user lacks Administrator', async () => {
    let ran = false;
    const command = withCommand('purge', makeCommand('admin', 'purge', async () => { ran = true; }));
    const interaction = makeInteraction('purge', {
      permissions: { has: () => false },
    });
    interaction.client = makeClient([command], ALL_FOLDERS);

    await interactionCreate.execute(interaction);

    assert.equal(ran, false);
    assertDenied(interaction, 'do not have permission', 'Admin');
  });

  it('blocks mod commands outside a server', async () => {
    let ran = false;
    const command = withCommand('timeout', makeCommand('mod', 'timeout', async () => { ran = true; }));
    const interaction = makeInteraction('timeout', {
      inGuild: false,
      guildId: null,
      permissions: { has: () => true },
    });
    interaction.client = makeClient([command], ALL_FOLDERS);

    await interactionCreate.execute(interaction);

    assert.equal(ran, false);
    assertDenied(interaction, 'only be used inside a server', 'Mod');
  });

  it('allows a mod command when the user has any mod permission', async () => {
    let ran = false;
    const command = withCommand('timeout', makeCommand('mod', 'timeout', async () => { ran = true; }));
    const interaction = makeInteraction('timeout', {
      permissions: { has: flag => flag === PermissionFlagsBits.ManageMessages },
    });
    interaction.client = makeClient([command], ALL_FOLDERS);

    await interactionCreate.execute(interaction);

    assert.equal(ran, true);
    assert.equal(interaction.calls.reply.length, 0);
  });

  it('blocks a mod command when the user has no mod permission', async () => {
    let ran = false;
    const command = withCommand('timeout', makeCommand('mod', 'timeout', async () => { ran = true; }));
    const interaction = makeInteraction('timeout', {
      permissions: { has: () => false },
    });
    interaction.client = makeClient([command], ALL_FOLDERS);

    await interactionCreate.execute(interaction);

    assert.equal(ran, false);
    assertDenied(interaction, 'do not have permission', 'Mod');
  });

  it('blocks dev commands when DEV_USER_IDS is not set', async () => {
    let ran = false;
    const command = withCommand('reload', makeCommand('dev', 'reload', async () => { ran = true; }));
    const interaction = makeInteraction('reload', { userId: '555555555555555555' });
    interaction.client = makeClient([command], ALL_FOLDERS);

    await interactionCreate.execute(interaction);

    assert.equal(ran, false);
    assertDenied(interaction, 'DEV_USER_IDS');
  });

  it('blocks dev commands for users not in DEV_USER_IDS', async () => {
    process.env.DEV_USER_IDS = '999999999999999999';
    let ran = false;
    const command = withCommand('reload', makeCommand('dev', 'reload', async () => { ran = true; }));
    const interaction = makeInteraction('reload', { userId: '555555555555555555' });
    interaction.client = makeClient([command], ALL_FOLDERS);

    await interactionCreate.execute(interaction);

    assert.equal(ran, false);
    assertDenied(interaction, 'restricted to Dev-Bot developers');
  });

  it('allows dev commands for users in DEV_USER_IDS', async () => {
    process.env.DEV_USER_IDS = '999999999999999999,555555555555555555';
    let ran = false;
    const command = withCommand('reload', makeCommand('dev', 'reload', async () => { ran = true; }));
    const interaction = makeInteraction('reload', { userId: '555555555555555555' });
    interaction.client = makeClient([command], ALL_FOLDERS);

    await interactionCreate.execute(interaction);

    assert.equal(ran, true);
    assert.equal(interaction.calls.reply.length, 0);
  });

  it('allows public commands without permissions in a server', async () => {
    let ran = false;
    const command = withCommand('ping', makeCommand('public', 'ping', async () => { ran = true; }));
    const interaction = makeInteraction('ping', { permissions: { has: () => false } });
    interaction.client = makeClient([command], ALL_FOLDERS);

    await interactionCreate.execute(interaction);

    assert.equal(ran, true);
    assert.equal(interaction.calls.reply.length, 0);
  });

  it('blocks a public command in a disabled public folder', async () => {
    let ran = false;
    const command = withCommand('ping', makeCommand('public', 'ping', async () => { ran = true; }));
    const interaction = makeInteraction('ping');
    interaction.client = makeClient([command], { ...ALL_FOLDERS, public: false });

    await interactionCreate.execute(interaction);

    assert.equal(ran, false);
    assertDenied(interaction, 'disabled from the dashboard', '`public/`');
  });

  it('replies with an error and the request id when a command throws', async () => {
    const command = withCommand('ping', makeCommand('public', 'ping', async () => {
      throw new Error('boom');
    }));
    const interaction = makeInteraction('ping');
    interaction.client = makeClient([command], ALL_FOLDERS);

    await interactionCreate.execute(interaction);

    assert.equal(interaction.calls.reply.length, 1);
    const reply = interaction.calls.reply[0];
    assert.match(reply.content, /Command failed \(`req_\d+_/);
    assert.equal(reply.flags, MessageFlags.Ephemeral);
  });
});
