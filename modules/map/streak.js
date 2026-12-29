// Weekly goal and recall schedule. Weeks run Monday to Sunday, by Sydney date.
// A week counts when it reaches GOAL. The current week is pending until it does, so it never breaks a run.
const TZ = 'Australia/Sydney';
const DAY = 864e5;
export const GOAL = 3; // sessions a week
// Days until a finished session is due for recall: after the session, then after each good review. The last gap repeats.
// shortcut: fixed gaps, the same for every session; replace with a real scheduler if reviews come due too early or late.
export const GAPS = [7, 30, 90];
export const RECALL = 5; // sessions in the day's one recall sitting
const ms = (ymd) => Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10));

export const sydneyDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
export const addDays = (ymd, n) => new Date(ms(ymd) + n * DAY).toISOString().slice(0, 10);
export const monday = (ymd) => addDays(ymd, -((new Date(ms(ymd)).getUTCDay() + 6) % 7));

// One entry per finished session, plus one per day with a review (reviewing three sessions in one sitting is one session).
export const activity = (nodes) => [
  ...nodes.map((n) => n.completed).filter(Boolean),
  ...new Set(nodes.flatMap((n) => n.reviews || [])),
];

export function weekly(dates, today = sydneyDay()) {
  const per = new Map();
  for (const d of dates) if (d && d <= today) per.set(monday(d), (per.get(monday(d)) || 0) + 1); // ignore future dates
  const start = monday(today);
  const count = per.get(start) || 0;
  let run = count >= GOAL ? 1 : 0;
  for (let w = addDays(start, -7); (per.get(w) || 0) >= GOAL; w = addDays(w, -7)) run++;
  return { start, count, run, left: Math.max(0, GOAL - count) };
}

// The day a finished session is next due for recall, or null.
export function dueDate(n) {
  if (n.status !== 'done') return null;
  const reviews = n.reviews || [];
  return addDays(reviews.at(-1) || n.completed, GAPS[Math.min(reviews.length, GAPS.length - 1)]);
}

// Due sessions, longest overdue first, but a different track each time while there is one: mixed recall works better.
export function dueList(nodes, today = sydneyDay()) {
  const due = nodes.map((n) => ({ n, d: dueDate(n) })).filter((x) => x.d && x.d <= today).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)).map((x) => x.n);
  const first = due.filter((n, i) => due.findIndex((m) => m.track === n.track) === i);
  return [...first, ...due.filter((n) => !first.includes(n))];
}

// Today's sitting. One logged review today finishes it, so the rest of the backlog never asks for more.
export const recallToday = (nodes, today = sydneyDay()) => (nodes.some((n) => n.reviews?.includes(today))
  ? { done: true, list: [] } : { done: false, list: dueList(nodes, today).slice(0, RECALL) });
