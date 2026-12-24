/** Payouts are on Fridays at 5 in the afternoon, US Eastern time, summer and winter. */

const eastern = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', hourCycle: 'h23' });
const read = (when: Date) => Object.fromEntries(eastern.formatToParts(when).map((p) => [p.type, p.value]));

/** The next payout after a moment. 5 pm Eastern is 21:00 or 22:00 UTC, depending on the season. */
export function nextPayday(now = new Date()): Date {
  for (let day = 0; day <= 8; day++) {
    for (const hour of [21, 22]) {
      const when = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + day, hour));
      const local = read(when);
      if (local.weekday === 'Fri' && Number(local.hour) === 17 && when > now) return when;
    }
  }
  throw new Error('No Friday was found');
}

/** The monthly night: the Saturday closest to the 15th, at 7 in the evening, US Eastern. Month from 0. */
export function monthlyNight(year: number, month: number): Date {
  const fifteenth = new Date(Date.UTC(year, month, 15)).getUTCDay();
  const day = 15 + ((6 - fifteenth + 3) % 7) - 3;
  // 7 pm Eastern is 23:00 that day or 00:00 the next in UTC, depending on the season.
  const late = new Date(Date.UTC(year, month, day, 23));
  return read(late).hour === '19' ? late : new Date(Date.UTC(year, month, day, 24));
}
