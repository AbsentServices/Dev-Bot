function formatUptime(totalSeconds) {
  const safeSeconds = Number.isFinite(totalSeconds) && totalSeconds > 0
    ? Math.floor(totalSeconds)
    : 0;

  const seconds = safeSeconds % 60;
  const minutes = Math.floor((safeSeconds / 60) % 60);
  const hours = Math.floor((safeSeconds / 3600) % 24);
  const days = Math.floor(safeSeconds / 86400);

  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  parts.push(`${seconds}s`);

  return parts.join(' ');
}

module.exports = formatUptime;