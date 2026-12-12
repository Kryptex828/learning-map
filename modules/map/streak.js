// Streak rules. A Sydney day counts if at least one session was completed on it.
// One rest day is forgiven in any rolling 7 days; a second miss inside that window breaks the streak.
// Today without a session yet is pending, not a miss.
const TZ = 'Australia/Sydney';
const DAY = 864e5;
const ms = (ymd) => Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10));

export const sydneyDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
export const addDays = (ymd, n) => new Date(ms(ymd) + n * DAY).toISOString().slice(0, 10);

function run(set, oldest, today) {
  const doneToday = set.has(today);
  let count = 0;
  let lastMiss = null;
  for (let d = doneToday ? today : addDays(today, -1); d >= oldest; d = addDays(d, -1)) {
    if (set.has(d)) count++;
    else if (lastMiss === null || ms(lastMiss) - ms(d) >= 7 * DAY) lastMiss = d;
    else break;
  }
  return { count, doneToday };
}

// atRisk: no session yet today and skipping it would cost streak days (the rest day is already used).
export function streak(dates, today = sydneyDay()) {
  const set = new Set(dates.filter((d) => d && d <= today)); // ignore bad or future dates
  const oldest = [...set].sort()[0];
  if (!oldest) return { count: 0, doneToday: false, atRisk: false, restUsed: false };
  const { count, doneToday } = run(set, oldest, today);
  const live = !doneToday && count > 0;
  return {
    count, doneToday,
    atRisk: live && run(set, oldest, addDays(today, 1)).count < count,
    restUsed: live && !set.has(addDays(today, -1)),
  };
}
