// Deterministic event fixture time: 12:00 Asia/Yerevan on a future date.
// Avoids events accidentally crossing local midnight when CI runs late at night.
export function futureNoon(days=1) {
  const local = new Date(Date.now() + 4*3600000);
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()+days, 8, 0, 0);
}
