// Streak unit checks. Node: `node modules/map/streak.test.mjs`. Browser: selftest.html imports results().
import { streak, sydneyDay, addDays } from './streak.js';

const T = '2026-12-12';
const days = (...offs) => offs.map((n) => addDays(T, n)); // days(0, -1) = today and yesterday
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function results() {
  const r = [];
  const t = (name, ok) => r.push([name, !!ok]);
  t('streak: empty log is 0', same(streak([], T), { count: 0, doneToday: false, atRisk: false, restUsed: false }));
  const a = streak(days(0, -1, -2), T);
  t('streak: consecutive days ending today', a.count === 3 && a.doneToday && !a.atRisk);
  const b = streak(days(-1, -2, -3), T);
  t('streak: today pending with rest day free is not at risk', b.count === 3 && !b.doneToday && !b.atRisk && !b.restUsed);
  const c = streak(days(-2, -3, -4), T);
  t('streak: rest day used yesterday, so today is at risk', c.count === 3 && c.atRisk && c.restUsed);
  const e = streak(days(-1, -2, -3, -5), T);
  t('streak: at risk when skipping would cost days', e.count === 4 && e.atRisk && !e.restUsed);
  t('streak: two missed days in a row break it', streak(days(-3, -4), T).count === 0);
  t('streak: second miss inside 7 days breaks it', streak(days(0, -2, -4), T).count === 2);
  t('streak: two misses 7 days apart are both forgiven', streak(days(0, -2, -3, -4, -5, -6, -7, -9), T).count === 8);
  t('streak: future dates ignored', streak(days(1, 2), T).count === 0);
  t('streak: duplicates count once', streak([T, T, addDays(T, -1)], T).count === 2);
  t('sydneyDay: 00:30 AEDT rolls to next day', sydneyDay(new Date('2026-12-11T13:30:00Z')) === '2026-12-12');
  t('sydneyDay: 23:59 AEDT stays', sydneyDay(new Date('2026-12-11T12:59:00Z')) === '2026-12-11');
  t('sydneyDay: AEST in winter', sydneyDay(new Date('2026-07-01T14:30:00Z')) === '2026-07-02' && sydneyDay(new Date('2026-07-01T13:59:00Z')) === '2026-07-01');
  t('addDays: month and year rollover', addDays('2026-12-31', 1) === '2027-01-01' && addDays('2027-03-01', -1) === '2027-02-28');
  return r;
}

if (typeof process !== 'undefined' && process.argv[1]?.endsWith('streak.test.mjs')) {
  const r = results();
  for (const [n, ok] of r) console.log((ok ? 'PASS ' : 'FAIL ') + n);
  process.exit(r.every(([, ok]) => ok) ? 0 : 1);
}
