/** Says when the next monthly night is, in the visitor's own time. Without JavaScript the rule stands alone. */
const line = document.getElementById('next-night');

const eastern = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' });

/** 7 pm Eastern on the Saturday closest to the 15th. A month past December runs into the next year. */
function nightOf(year: number, month: number): Date {
  const weekday = new Date(Date.UTC(year, month, 15)).getUTCDay();
  const day = 15 + (weekday < 3 ? -1 - weekday : 6 - weekday);
  // Eastern is four hours behind UTC in summer and five in winter.
  const summer = new Date(Date.UTC(year, month, day, 23));
  return eastern.format(summer) === '19' ? summer : new Date(Date.UTC(year, month, day, 24));
}

if (line) {
  const { first = '', firstName = '', next = '' } = line.dataset;
  // A night that began less than two hours ago is still the one to show.
  const from = Math.max(Date.now() - 2 * 3_600_000, Date.parse(first));
  const now = new Date(from);
  let month = now.getUTCMonth() - 1;
  let night = nightOf(now.getUTCFullYear(), month);
  while (night.getTime() < from) night = nightOf(now.getUTCFullYear(), ++month);
  const when = night.toLocaleString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  });
  const name = night.getTime() === nightOf(Number(first.slice(0, 4)), Number(first.slice(5, 7)) - 1).getTime() ? `${firstName}, ` : '';
  line.textContent = `${next}: ${name}${when}.`;
  line.hidden = false;
}
