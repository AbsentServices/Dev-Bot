const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeDomain, inspectMessageLinks } = require('../src/utils/linkFilter');

const baseFilter = {
  enabled: true,
  blockDiscordInvites: true,
  allowedDomains: [],
  blockedDomains: [],
};

describe('normalizeDomain', () => {
  it('lowercases, strips scheme, path and wildcard prefix', () => {
    assert.equal(normalizeDomain('  HTTPS://Example.COM/path?x=1 '), 'example.com');
    assert.equal(normalizeDomain('*.evil.test'), 'evil.test');
    assert.equal(normalizeDomain(''), '');
  });
});

describe('inspectMessageLinks', () => {
  it('does nothing when the filter is disabled', () => {
    const result = inspectMessageLinks('https://evil.test https://discord.gg/abc', {
      ...baseFilter,
      enabled: false,
    });
    assert.equal(result.flagged, false);
  });

  it('does not flag empty content', () => {
    assert.equal(inspectMessageLinks('', baseFilter).flagged, false);
    assert.equal(inspectMessageLinks(null, baseFilter).flagged, false);
  });

  it('flags Discord invites when blockDiscordInvites is on', () => {
    const a = inspectMessageLinks('join https://discord.gg/abc123', baseFilter);
    assert.equal(a.flagged, true);
    assert.equal(a.reason, 'discord-invite');

    const b = inspectMessageLinks('join https://discord.com/invite/abc123', baseFilter);
    assert.equal(b.flagged, true);
    assert.equal(b.reason, 'discord-invite');
  });

  it('allows Discord invites when blockDiscordInvites is off and no domain lists apply', () => {
    const result = inspectMessageLinks('join https://discord.gg/abc123', {
      ...baseFilter,
      blockDiscordInvites: false,
    });
    assert.equal(result.flagged, false);
  });

  it('flags blocked domains and their subdomains', () => {
    const filter = { ...baseFilter, blockedDomains: ['evil.test'] };

    const exact = inspectMessageLinks('visit https://evil.test/page', filter);
    assert.equal(exact.flagged, true);
    assert.equal(exact.reason, 'blocked-domain:evil.test');

    const sub = inspectMessageLinks('visit https://a.b.evil.test/page', filter);
    assert.equal(sub.flagged, true);
    assert.equal(sub.reason, 'blocked-domain:a.b.evil.test');
  });

  it('does not treat a partial name match as a blocked domain', () => {
    const filter = { ...baseFilter, blockedDomains: ['evil.test'] };
    const result = inspectMessageLinks('visit https://notevil.test/page', filter);
    assert.equal(result.flagged, false);
  });

  it('flags unlisted domains when an allow list is set', () => {
    const filter = { ...baseFilter, allowedDomains: ['github.com'] };

    const allowed = inspectMessageLinks('https://github.com/org/repo', filter);
    assert.equal(allowed.flagged, false);

    const allowedSub = inspectMessageLinks('https://gist.github.com/abc', filter);
    assert.equal(allowedSub.flagged, false);

    const unlisted = inspectMessageLinks('https://unlisted.test/x', filter);
    assert.equal(unlisted.flagged, true);
    assert.equal(unlisted.reason, 'unlisted-domain:unlisted.test');
  });

  it('flags blocked domains even when the allow list is set', () => {
    const filter = {
      ...baseFilter,
      allowedDomains: ['github.com', 'bad.test'],
      blockedDomains: ['bad.test'],
    };
    const result = inspectMessageLinks('https://bad.test/x', filter);
    assert.equal(result.flagged, true);
    assert.equal(result.reason, 'blocked-domain:bad.test');
  });

  it('ignores plain text without links and malformed URLs', () => {
    const filter = { ...baseFilter, blockDiscordInvites: false, blockedDomains: ['evil.test'] };
    assert.equal(inspectMessageLinks('hello world', filter).flagged, false);
    assert.equal(inspectMessageLinks('bad http://', filter).flagged, false);
  });
});
