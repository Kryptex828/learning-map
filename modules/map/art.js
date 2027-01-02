// Cover art: one poster-style scene per course that changes from session to session, so new sessions get a cover automatically.
// Pure: art(trackId, colour index, session position from 0, sessions in the course) -> SVG string. Decorative, so always aria-hidden.
const CREAM = '#FFF3DC';
const GROUND = ['#EE5230', '#0C6152', '#F4B32C', '#5738CC', '#1F62C4', '#D6467F', '#5C8A1E', '#44546A']; // same order as --c-line-0 to 7 in tokens.css
const wrap = (bg, body, keep = 'YMid') => `<svg class="art" viewBox="0 0 100 100" preserveAspectRatio="xMid${keep} slice" aria-hidden="true"><rect width="100" height="100" fill="${bg}"/>${body}</svg>`;
const r1 = (v) => Math.round(v * 10) / 10;

// High-lift: a wing in the airflow. The flap and slat extend as the course goes on.
function wing(bg, i, n) {
  const t = n > 1 ? i / (n - 1) : 0;
  const flow = [0, 1, 2, 3].map((k) => `<path d="M-5 ${r1(27 + k * 6)}C18 ${r1(25 + k * 5)} 34 ${r1(13 + k * 6)} 54 ${r1(19 + k * 5.4)}S88 ${r1(37 + k * 4.6 + 12 * t)} 106 ${r1(42 + k * 5 + 26 * t)}"/>`).join('')
    + [0, 1, 2].map((k) => `<path d="M-5 ${72 + k * 8}C24 ${72 + k * 8} 52 ${r1(70 + k * 8)} 70 ${r1(72 + k * 8 + 5 * t)}S96 ${r1(80 + k * 7 + 12 * t)} 106 ${r1(86 + k * 7 + 18 * t)}"/>`).join('');
  return wrap(bg, `<circle cx="${r1(80 - 58 * t)}" cy="17" r="9" fill="#FFC2A3"/><g fill="none" stroke="#B02E10" stroke-width="1.7">${flow}</g>
    <path d="M17 58C16 48 28 43 42 43C54 43 64 47 72 52C67 54 65 57 64 60C46 63 19 66 17 58Z" fill="${CREAM}"/>
    <path transform="translate(${r1(-3 * t)} ${r1(3 * t)}) rotate(${r1(-16 * t)} 14 54)" d="M13 62C9 54 14 47 24 44C18 49 15 55 17 62Z" fill="${CREAM}"/>
    <path transform="translate(${r1(3 * t)} ${r1(3 * t)}) rotate(${r1(34 * t)} 68 57)" d="M67 59C68 53 76 53 95 62C84 64 70 65 67 59Z" fill="#38130A"/>`);
}

// Reliability: a fault tree. Gate types, branch count and the highlighted cause change.
function tree(bg, i) {
  const and = (x, y, s, f) => `<path d="M${x - s} ${y + s}V${y}A${s} ${s} 0 0 1 ${x + s} ${y}V${y + s}Z" fill="${f}"/>`;
  const or = (x, y, s, f) => `<path d="M${x - s} ${y + s}C${x - s} ${r1(y - s * 0.1)} ${r1(x - s * 0.5)} ${r1(y - s * 0.7)} ${x} ${r1(y - s * 1.1)}C${r1(x + s * 0.5)} ${r1(y - s * 0.7)} ${x + s} ${r1(y - s * 0.1)} ${x + s} ${y + s}C${r1(x + s * 0.5)} ${r1(y + s * 0.6)} ${r1(x - s * 0.5)} ${r1(y + s * 0.6)} ${x - s} ${y + s}Z" fill="${f}"/>`;
  const event = (x, y, s, f) => `<circle cx="${x}" cy="${y}" r="${s}" fill="${f}"/>`;
  const kids = i < 18 ? 2 + (i % 3) : 5; const s = [0, 0, 13, 10, 8, 7][kids]; // the small trees repeat after 18
  const xs = Array.from({ length: kids }, (_, k) => r1(50 + (k - (kids - 1) / 2) * (84 / kids)));
  const lap = Math.floor(i / 3); const hot = (i * 2 + 1 + lap) % kids;
  const lines = `<path d="M50 -2V20M50 40V53M${xs[0]} 53H${xs.at(-1)}${xs.map((x) => `M${x} 53V102`).join('')}" fill="none" stroke="#7FD9BD" stroke-width="2.4" stroke-linecap="square"/>`;
  return wrap(bg, lines + (i % 2 ? or : and)(50, 29, 15, CREAM) + xs.map((x, k) => [event, and, or][(k + i + lap) % 3](x, 73, s, k === hot ? '#FFC23D' : CREAM)).join(''));
}

// Money: stacks of coins that grow through the course, one of them picked out.
function coins(bg, i, n) {
  const hot = (i * 3 + 4) % 5;
  const stacks = [0, 1, 2, 3, 4].map((k) => {
    const x = 12 + k * 19; const high = 1 + ((i * 2 + k * 3) % 4) + Math.round((k + 1) * (0.3 + (n > 1 ? i / (n - 1) : 0)) * 0.9);
    return Array.from({ length: high }, (_, j) => { const y = 95 - j * 6.4; return `<path d="M${x - 9} ${r1(y - 5)}v5a9 3.4 0 0 0 18 0v-5z" fill="${k === hot ? '#8E2F00' : '#4A2300'}"/><ellipse cx="${x}" cy="${r1(y - 5)}" rx="9" ry="3.4" fill="${k === hot ? '#FF7038' : CREAM}"/>`; }).join('');
  }).join('');
  return wrap(bg, `<rect y="88" width="100" height="12" fill="#DE970F"/>${stacks}`, 'YMax'); // cropped from the top, so the stacks keep their feet
}

// Judgment: classic optical illusions, because the course is about how the mind misleads you.
function illusion(bg, i) {
  const LILAC = '#C5B4FF'; const HOT = '#FF8A5B'; const DEEP = '#2A1680';
  const ring = (cx, cy, R, r, k) => Array.from({ length: k }, (_, j) => { const a = (j / k) * 2 * Math.PI; return `<circle cx="${r1(cx + R * Math.cos(a))}" cy="${r1(cy + R * Math.sin(a))}" r="${r}" fill="${LILAC}"/>`; }).join('');
  const pac = (x, y, a) => `<path transform="translate(${x} ${y}) rotate(${a})" d="M0 0L13 7.5A15 15 0 1 1 13 -7.5Z" fill="${CREAM}"/>`; // a disc with a 60 degree bite
  const arrow = (y, d) => `<path d="M22 ${y}H78M${22 + d} ${y - 9}L22 ${y}L${22 + d} ${y + 9}M${78 - d} ${y - 9}L78 ${y}L${78 - d} ${y + 9}"/>`;
  const scenes = [
    () => `<path d="M50 13a37 37 0 0 1 0 74z" fill="${CREAM}"/><path d="M50 13a37 37 0 0 0 0 74z" fill="${DEEP}"/><circle cx="50" cy="50" r="12" fill="${HOT}"/>`, // two halves of one mind
    () => ring(30, 41, 22, 8.8, 6) + ring(77, 69, 13, 3.6, 8) + `<circle cx="30" cy="41" r="8" fill="${HOT}"/><circle cx="77" cy="69" r="8" fill="${HOT}"/>`, // Ebbinghaus: the orange dots are the same size
    () => pac(50, 23, 90) + pac(23, 70, -30) + pac(77, 70, 210), // Kanizsa: the triangle is not there
    () => `<g fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><g stroke="${CREAM}">${arrow(33, 10)}</g><g stroke="${HOT}">${arrow(67, -10)}</g></g>`, // Muller-Lyer: same length
    () => `<g stroke="${LILAC}" stroke-width="3"><path d="M10 104L44 -4M90 104L56 -4"/>${[14, 28, 44, 62, 82].map((y) => `<path d="M${r1(39 - y * 0.32)} ${y}H${r1(61 + y * 0.32)}" stroke-width="1.6"/>`).join('')}</g><g fill="${HOT}"><rect x="35" y="19" width="30" height="6" rx="1"/><rect x="35" y="70" width="30" height="6" rx="1"/></g>`, // Ponzo: same width
    () => `<g stroke="${LILAC}" stroke-width="1.4">${Array.from({ length: 18 }, (_, j) => { const a = (j / 18) * Math.PI; const x = 80 * Math.cos(a); const y = 80 * Math.sin(a); return `<path d="M${r1(50 - x)} ${r1(50 - y)}L${r1(50 + x)} ${r1(50 + y)}"/>`; }).join('')}</g><g stroke="${HOT}" stroke-width="4"><path d="M36 -2V102M64 -2V102"/></g>`, // Hering: both lines are straight
    () => `<g fill="${CREAM}">${[0, 1, 2, 3, 4].map((y) => [0, 1, 2, 3, 4].map((x) => `<rect x="${3 + x * 20}" y="${3 + y * 20}" width="14" height="14"/>`).join('')).join('')}</g>`, // Hermann grid: grey dots that vanish
    () => `<g fill="none" stroke-width="5">${[44, 35, 26, 17, 8].map((r, j) => `<circle cx="${50 + j * 1.6}" cy="${50 + j * 1.6}" r="${r}" stroke="${j % 2 ? HOT : CREAM}"/>`).join('')}</g>`, // a tunnel or a cone
  ];
  return wrap(bg, scenes[i % scenes.length]());
}

// Habits: a loop of repeats. More of them are filled in as the course goes on.
function loop(bg, i, n) {
  const on = Math.round(((i + 1) / Math.max(n, 1)) * 12);
  const dots = Array.from({ length: 12 }, (_, k) => { const a = (k / 12) * 2 * Math.PI - Math.PI / 2; return `<circle cx="${r1(50 + 34 * Math.cos(a))}" cy="${r1(50 + 34 * Math.sin(a))}" r="${k < on ? 7.5 : 3.5}" fill="${k === on - 1 ? '#FFC23D' : k < on ? CREAM : '#9CC3FF'}"/>`; }).join('');
  return wrap(bg, `${dots}<path transform="rotate(${i * 120} 50 50)" d="M50 36a14 14 0 1 1 -14 14" fill="none" stroke="#9CC3FF" stroke-width="5" stroke-linecap="round"/>`);
}

// Influence: a crowd of arrows, all turned towards one point that moves from session to session.
function sway(bg, i) {
  const [hx, hy] = [[50, 50], [18, 18], [82, 34], [34, 82], [82, 82]][i % 5];
  const crowd = [0, 1, 2, 3, 4].flatMap((y) => [0, 1, 2, 3, 4].map((x) => [10 + x * 20, 10 + y * 20])).filter(([x, y]) => Math.hypot(x - hx, y - hy) > 17);
  return wrap(bg, `${crowd.map(([x, y]) => `<path transform="translate(${x} ${y}) rotate(${r1((Math.atan2(hy - y, hx - x) * 180) / Math.PI)})" d="M7 0L-5 5.5L-2 0L-5 -5.5Z" fill="${CREAM}"/>`).join('')}<circle cx="${hx}" cy="${hy}" r="10" fill="#FFC23D"/>`);
}

// People: round heads and shoulders. The group and the one picked out change.
function people(bg, i) {
  const k = 2 + (i % 4); const hot = (i * 2 + 1 + Math.floor(i / 4)) % k; const s = [0, 0, 19, 15, 12, 10][k];
  return wrap(bg, Array.from({ length: k }, (_, j) => {
    const x = r1(50 + (j - (k - 1) / 2) * (86 / k)); const y = j % 2 ? 56 : 48; const f = j === hot ? '#FFC23D' : j % 2 ? '#CFE8A0' : CREAM;
    return `<path d="M${r1(x - s * 1.25)} 102V${r1(y + s * 2.4)}a${r1(s * 1.25)} ${r1(s * 1.25)} 0 0 1 ${r1(s * 2.5)} 0V102Z" fill="${f}"/><circle cx="${x}" cy="${y}" r="${s}" fill="${f}" stroke="${bg}" stroke-width="2.5"/>`;
  }).join(''));
}

// Economics: supply and demand. The curves shift, and the crossing point moves with them.
function market(bg, i) {
  const d = [0, 14, -12, 8, -18][i % 5]; const x = 50 + d / 2; const y = 50 - d / 2; // the lines y = 100 - x and y = x - d cross here
  return wrap(bg, `<g stroke="#8FA3BA" stroke-width="1.4">${[20, 40, 60, 80].map((g) => `<path d="M${g} 0V100M0 ${g}H100"/>`).join('')}</g><path d="M${r1(x)} 100V${r1(y)}H0" fill="none" stroke="#FFC23D" stroke-width="2.4" stroke-dasharray="5 4"/>
    <g fill="none" stroke-width="6"><path d="M-5 105L105 -5" stroke="${CREAM}"/><path d="M${d - 5} -5L${d + 110} 110" stroke="#FF8A5B"/></g><circle cx="${r1(x)}" cy="${r1(y)}" r="8" fill="#FFC23D"/>`);
}

// Any course added later: overlapping quarter circles.
const arcs = (bg, i) => wrap(bg, [0, 1, 2, 3].map((k) => { const x = (k % 2) * 50; const y = Math.floor(k / 2) * 50; return `<path transform="rotate(${((i + k * 3) % 4) * 90} ${x + 25} ${y + 25})" d="M${x} ${y}h50a50 50 0 0 1 -50 50z" fill="${(i + k) % 3 ? CREAM : '#FFFFFF55'}"/>`; }).join(''));

const SCENES = { course: wing, rel: tree, fin: coins, jd: illusion, hab: loop, inf: sway, ppl: people, eco: market };
export const art = (trackId, colour, i, n) => (SCENES[trackId] || arcs)(GROUND[colour % GROUND.length], i, n);
