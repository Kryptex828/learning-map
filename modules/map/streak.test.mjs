// Weekly goal and recall checks. Node: `node modules/map/streak.test.mjs`. Browser: selftest.html imports results().
import { weekly, activity, dueDate, dueList, monday, sydneyDay, addDays, GOAL } from './streak.js';

const T = '2026-12-16'; // a Wednesday; its week starts Monday 14 Dec
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const full = (mon) => Array.from({ length: GOAL }, (_, i) => addDays(mon, i)); // a week that meets the goal

export function results() {
  const r = [];
  const t = (name, ok) => r.push([name, !!ok]);
  t('week: empty log', same(weekly([], T), { start: '2026-12-14', count: 0, run: 0, left: GOAL }));
  t('week: Monday starts it, Sunday ends it', monday('2026-12-14') === '2026-12-14' && monday('2026-12-20') === '2026-12-14' && monday('2026-12-21') === '2026-12-21');
  t('week: two sessions on one day both count', weekly([T, T], T).count === 2);
  t('week: last Sunday is not this week', weekly(['2026-12-13'], T).count === 0);
  t('run: an unfinished current week does not break it', weekly([...full('2026-12-07'), ...full('2026-11-30')], T).run === 2);
  t('run: meeting the goal adds this week', weekly([...full('2026-12-14'), ...full('2026-12-07')], '2026-12-20').run === 2);
  t('run: a week under the goal breaks it', weekly([...full('2026-12-07').slice(1), ...full('2026-11-30')], T).run === 0);
  t('week: future dates ignored', weekly([addDays(T, 1)], T).count === 0);
  const n = (id, track, completed, reviews = []) => ({ id, track, status: completed ? 'done' : 'available', completed, reviews });
  t('activity: reviews on one day count once', activity([n('a', 'x', '2026-12-01', ['2026-12-10']), n('b', 'x', '2026-12-02', ['2026-12-10'])]).length === 3);
  t('due: 3 days after the session, then 10, 30, 90, 90', dueDate(n('a', 'x', '2026-12-01')) === '2026-12-04'
    && dueDate(n('a', 'x', '2026-12-01', ['2026-12-05'])) === '2026-12-15'
    && dueDate(n('a', 'x', '2026-01-01', ['2026-01-04', '2026-01-14', '2026-02-13', '2026-05-14'])) === '2026-08-12');
  t('due: unfinished sessions are never due', dueDate(n('a', 'x', null)) === null);
  t('due: works before map.json has a reviews field', dueDate({ status: 'done', completed: '2026-12-01' }) === '2026-12-04');
  const list = dueList([n('a', 'x', '2026-12-01'), n('b', 'x', '2026-12-02'), n('c', 'y', '2026-12-03'), n('d', 'y', '2026-12-15')], T).map((q) => q.id);
  t('due: oldest first, tracks mixed, not-yet-due left out', same(list, ['a', 'c', 'b']));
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
