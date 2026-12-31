const URL_RE = /\bhttps?:\/\/[^\s<>()]+/gi;
const INVITE_RE = /(?:discord\.gg|discord(?:app)?\.com\/invite)\/([a-zA-Z0-9-]+)/i;

function normalizeDomain(entry) {
  return String(entry || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .replace(/^\*\./, '');
}

function matchesDomainList(hostname, list) {
  return list.some(raw => {
    const domain = normalizeDomain(raw);
    return domain && (hostname === domain || hostname.endsWith(`.${domain}`));
  });
}

function inspectMessageLinks(content, filterConfig = {}) {
  if (!filterConfig.enabled || !content) {
    return { flagged: false };
  }

  if (filterConfig.blockDiscordInvites && INVITE_RE.test(content)) {
    return { flagged: true, reason: 'discord-invite' };
  }

  const allowed = Array.isArray(filterConfig.allowedDomains) ? filterConfig.allowedDomains : [];
  const blocked = Array.isArray(filterConfig.blockedDomains) ? filterConfig.blockedDomains : [];
  const matches = content.match(URL_RE) || [];

  for (const rawUrl of matches) {
    let hostname = '';
    try {
      hostname = new URL(rawUrl).hostname.toLowerCase();
    } catch {
      continue;
    }

    if (matchesDomainList(hostname, blocked)) {
      return { flagged: true, reason: `blocked-domain:${hostname}` };
    }

    if (allowed.length > 0 && !matchesDomainList(hostname, allowed)) {
      return { flagged: true, reason: `unlisted-domain:${hostname}` };
    }
  }

  return { flagged: false };
}

module.exports = { normalizeDomain, inspectMessageLinks };