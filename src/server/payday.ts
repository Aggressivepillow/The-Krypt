/** Payouts are on Fridays at 5 in the afternoon, US Eastern time, summer and winter. */

const eastern = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', hourCycle: 'h23' });
const read = (when: Date) => Object.fromEntries(eastern.formatToParts(when).map((p) => [p.type, p.value]));

const clock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const onClock = (when: Date) => {
  const p = Object.fromEntries(clock.formatToParts(when).map((part) => [part.type, part.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
};

/** The moment that "2027-01-31 20:00" names on a US Eastern clock, or null if it names none. */
export function easternTime(text: string): Date | null {
  const found = /^(\d{4})-(\d\d)-(\d\d)[ T](\d{1,2}):(\d\d)$/.exec(text.trim());
  if (!found) return null;
  const [year, month, day, hour, minute] = found.slice(1).map(Number) as [number, number, number, number, number];
  const wanted = `${found[1]}-${found[2]}-${found[3]} ${found[4]!.padStart(2, '0')}:${found[5]}`;
  // Eastern is four or five hours behind UTC. Only a time that reads back the same is real.
  for (const behind of [4, 5]) {
    const when = new Date(Date.UTC(year, month - 1, day, hour + behind, minute));
    if (onClock(when) === wanted) return when;
  }
  return null;
}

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
