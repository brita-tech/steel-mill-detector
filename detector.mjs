// Flags steel mills whose night heat drops far below normal, and writes detector.html. Run: node detector.mjs
// Needs mills-hotspots.json, which more-mills.mjs downloads. Every run also saves NASA's latest week and refreshes the live readings.
import assert from 'node:assert';
import fs from 'node:fs';
import { fillGaps } from './fill-gaps.mjs';
import { collect, MILLS, names } from './mills.mjs';
import { suddenStops } from './sudden.mjs';

const INFO = {
  gary: ['Gary Works', 'Gary, Indiana'], indianaHarbor: ['Indiana Harbor', 'East Chicago, Indiana'],
  burnsHarbor: ['Burns Harbor', 'Burns Harbor, Indiana'], cleveland: ['Cleveland Works', 'Cleveland, Ohio'],
  middletown: ['Middletown Works', 'Middletown, Ohio'], graniteCity: ['Granite City Works', 'Granite City, Illinois'],
  braddock: ['Edgar Thomson', 'Braddock, Pennsylvania'], dearborn: ['Dearborn Works', 'Dearborn, Michigan'],
  butler: ['Butler', 'Butler, Indiana'], crawfordsville: ['Crawfordsville', 'Crawfordsville, Indiana'],
  berkeley: ['Berkeley', 'Huger, South Carolina'], decatur: ['Decatur', 'Decatur, Alabama'],
  columbus: ['Columbus', 'Columbus, Mississippi'], osceola: ['Big River', 'Osceola, Arkansas'],
  hickman: ['Hickman and Yamato', 'Blytheville, Arkansas'], delta: ['North Star', 'Delta, Ohio'],
  sinton: ['Sinton', 'Sinton, Texas'],
};
// Changes confirmed in news reports. An alert that starts inside one of these spans counts as explained.
const EVENTS = [
  ['graniteCity', '2023-09', '2026-03', 'Furnace idled in fall 2023, restarted March 30, 2026', 'https://www.aist.org/u-s-steel-resumes-operations-on-granite-city-works%E2%80%99-blast-furnace-b'],
  ['dearborn', '2025-07', '2026-12', 'Furnace idled in July 2025', 'https://www.steelmarketupdate.com/2025/07/28/cliffs-confirms-cleveland-furnace-restart-dearborn-furnace-idling/'],
  ['cleveland', '2022-03', '2022-08', 'Furnace rebuild, March to August 2022', 'https://www.argusmedia.com/en/news-and-insights/latest-market-news/2301333-cliffs-cleveland-furnace-down-for-over-100-days'],
  ['cleveland', '2024-10', '2025-07', 'One furnace on standby from October 2024 to July 2025', 'https://www.steelmarketupdate.com/2025/03/25/cliffs-to-idle-dearborn-blast-furnace-and-restart-cleveland-furnace-by-july/'],
];
// Short stops confirmed by a company or trade press: [mill, first day, last day, what happened, source].
const STOPS = [
  ['sinton', '2023-07-01', '2023-07-28', 'Breakdown of caster equipment. Announced July 7, 2023', 'https://www.sec.gov/Archives/edgar/data/1022671/000110465923079559/tm2320953d1_ex99-1.htm'],
  ['crawfordsville', '2026-10-01', '2026-10-31', 'Planned 14-day maintenance in October 2026', 'https://www.fastmarkets.com/insights/fall-winter-outages-to-take-out-1-mln-tons-of-hrc-in-us-market/'],
  ['osceola', '2026-10-01', '2026-10-31', 'Planned 10-day maintenance in October 2026', 'https://www.fastmarkets.com/insights/fall-winter-outages-to-take-out-1-mln-tons-of-hrc-in-us-market/'],
  ['dearborn', '2025-07-01', '2025-12-31', 'Furnace idled in July 2025', 'https://www.steelmarketupdate.com/2025/07/28/cliffs-confirms-cleveland-furnace-restart-dearborn-furnace-idling/'],
];
const BACK = 0.75; // an alert ends when heat is back above 75% of normal
const median = a => { const b = [...a].sort((x, y) => x - y), h = b.length >> 1; return b.length % 2 ? b[h] : (b[h - 1] + b[h]) / 2; };

// level[i] = mill heat over 3 months divided by the typical mill, which cancels clouds and seasons.
// Normal = median of the last 12 months without an alert, so a long shutdown never becomes the new normal.
function detect(level, limit) {
  const normal = [], ratio = [], alerts = [];
  let open = null;
  level.forEach((v, i) => {
    const r = v !== null && normal.length >= 10 ? v / median(normal.slice(-12)) : null;
    ratio.push(r);
    if (r !== null && !open && r < limit) alerts.push(open = { start: i, end: null });
    else if (r !== null && open && r > BACK) { open.end = i; open = null; }
    if (v > 0 && !open) normal.push(v);
  });
  return { ratio, alerts, normal: median(normal.slice(-12)) };
}
{
  const up = Array(12).fill(1);
  const { alerts } = detect([...up, ...Array(20).fill(0.1), 1, 1], 0.4);
  assert.deepEqual(alerts, [{ start: 12, end: 32 }]);
  assert.deepEqual(detect([...up, 0.6, 1], 0.4).alerts, []);
}

// NASA's open feed only holds about a week, so every run adds it to saved-nights.json, which cannot be downloaded again.
const SAVED = 'saved-nights.json';
const saved = fs.existsSync(SAVED) ? JSON.parse(fs.readFileSync(SAVED)) : { nights: [], spots: [], clear: [] };
const save = () => { fs.writeFileSync(SAVED + '.tmp', JSON.stringify(saved)); fs.renameSync(SAVED + '.tmp', SAVED); }; // swap in one step so a crash cannot damage it
let feedError = null;
try {
  const feeds = await Promise.all([['noaa-20-viirs-c2', 'J1'], ['noaa-21-viirs-c2', 'J2']].map(async ([dir, code]) => {
    const r = await fetch(`https://firms.modaps.eosdis.nasa.gov/data/active_fire/${dir}/csv/${code}_VIIRS_C2_USA_contiguous_and_Hawaii_7d.csv`, { signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(`NASA feed ${r.status}`);
    return (await r.text()).trim().split('\n').map(l => l.split(','));
  }));
  assert.equal(feeds[0][0][5], 'acq_date');
  const rows = feeds.flatMap(f => f.slice(1)).filter(c => c[12].trim() === 'N');
  assert(rows.length > 100, 'NASA feed looks empty');
  // NASA later corrects its first quick readings, so replace a night instead of adding to it.
  // The feed's oldest night may be cut short: it is only used if it has at least as many hot spots as the saved copy.
  const collected = collect();
  for (const c of rows) collected.add(+c[0], +c[1], c[5], +c[11]);
  const inFeed = [...new Set(rows.map(c => c[5]))].sort();
  const fresh = collected.result(), byNight = list => Object.groupBy(list, s => s[1]);
  const [newSpots, newClear, oldSpots, oldClear] = [fresh.spots, fresh.clear, saved.spots, saved.clear].map(byNight);
  for (const d of inFeed) if (d !== inFeed[0] || (newSpots[d]?.length ?? 0) >= (oldSpots[d]?.length ?? 0)) {
    oldSpots[d] = newSpots[d] ?? [];
    oldClear[d] = newClear[d] ?? [];
  }
  saved.nights = [...new Set([...saved.nights, ...inFeed])].sort();
  saved.spots = saved.nights.flatMap(d => oldSpots[d] ?? []);
  saved.clear = saved.nights.flatMap(d => oldClear[d] ?? []);
  save();
  const filled = await fillGaps(saved);
  if (filled) { save(); console.log(`Filled ${filled} missing nights`); }
} catch (e) { feedError = e.message; }

const months = [2021, 2022, 2023, 2024, 2025].flatMap(y => Array.from({ length: 12 }, (_, m) => `${y}-${String(m + 1).padStart(2, '0')}`));
// Add each later month that has at least 25 saved nights, stopping at the first gap.
for (let y = 2026, m = 1; ; m === 12 ? (y++, m = 1) : m++) {
  const t = `${y}-${String(m).padStart(2, '0')}`;
  const have = saved.nights.filter(d => d.startsWith(t)).length;
  if (have < 25 || saved.nights.at(-1).startsWith(t)) break;
  months.push(t);
}
const past = JSON.parse(fs.readFileSync('mills-hotspots.json'));
const allSpots = [...past.spots, ...saved.spots], allClear = [...past.clear, ...saved.clear];
const heat = Object.fromEntries(names.map(m => [m, Array(months.length).fill(0)]));
for (const [mill, date, mw] of allSpots) {
  const i = months.indexOf(date.slice(0, 7));
  if (i >= 0) heat[mill][i] += mw;
}
const three = (m, i) => heat[m][i] + heat[m][i - 1] + heat[m][i - 2];
const level = m => months.map((_, i) => i < 2 ? null : three(m, i) / median(names.filter(o => o !== m).map(o => three(o, i))));

// Live reading: heat over the saved nights in the last 90 days, once there are at least 28 of them.
const NEED = 28;
const latest = saved.nights.at(-1) ?? null;
const since = latest && new Date(Date.parse(latest) - 89 * 864e5).toISOString().slice(0, 10);
const nights = saved.nights.filter(d => d >= since);
const liveHeat = Object.fromEntries(names.map(m => [m, saved.spots.filter(s => s[0] === m && s[1] >= since).reduce((t, s) => t + s[2], 0)]));
const liveLevel = m => nights.length < NEED ? null : liveHeat[m] / median(names.filter(o => o !== m).map(o => liveHeat[o]));
const week = saved.nights.slice(-7);
const recent = latest && { updated: latest, total: nights.length, need: NEED, of: week.length };

// State outlines for the map, as plain lines.
if (!fs.existsSync('states.json')) {
  const r = await fetch('https://cdn.jsdelivr.net/npm/us-atlas@3.0.1/states-10m.json');
  if (!r.ok) throw new Error(`State outlines ${r.status}`);
  fs.writeFileSync('states.json', await r.text());
}
const topo = JSON.parse(fs.readFileSync('states.json'));
const point = (lon, lat) => [(lon + 99.5) * 0.8 * 25, (44 - lat) * 25];
const { scale, translate } = topo.transform;
const map = topo.arcs.map(arc => {
  let x = 0, y = 0;
  const pts = arc.map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]);
  if (!pts.some(([lon, lat]) => lon > -100 && lon < -76 && lat > 25 && lat < 45)) return '';
  const px = pts.map(([lon, lat]) => point(lon, lat).map(Math.round).join(' '));
  return 'M' + px.filter((p, i) => p !== px[i - 1]).join('L');
}).join('');

const mills = names.map(id => {
  const [w, s, e, n] = MILLS[id];
  const l = level(id);
  const rules = Object.fromEntries([40, 50].map(limit => {
    const { ratio, alerts, normal } = detect(l, limit / 100);
    const now = liveLevel(id);
    return [limit, {
      now: now === null ? null : Math.round(100 * now / normal),
      ratio: ratio.map(r => r === null ? null : Math.round(r * 100)),
      alerts: alerts.map(a => {
        const hit = EVENTS.find(([m, from, to]) => m === id && months[a.start] >= from && months[a.start] <= to);
        return { ...a, why: hit?.[3] ?? null, url: hit?.[4] ?? null };
      }),
    }];
  }));
  return { id, name: INFO[id][0], place: INFO[id][1], xy: point((w + e) / 2, (s + n) / 2).map(Math.round), rules, nights: recent && new Set(saved.spots.filter(s => s[0] === id && week.includes(s[1])).map(s => s[1])).size };
});
for (const limit of [40, 50]) {
  const all = mills.flatMap(m => m.rules[limit].alerts.map(a => `  ${m.name}: ${months[a.start]} to ${a.end ? months[a.end] : 'still low'} - ${a.why ?? 'no known cause'}`));
  console.log(`Alerts below ${limit}% of normal:\n${all.join('\n')}`);
}
const stops = names.flatMap(id => suddenStops(id, allSpots, allClear).map(s => {
  const hit = STOPS.find(([m, from, to]) => m === id && s.from >= from && s.from <= to);
  // Mills usually take planned maintenance in the fall, so a stop then is less of a surprise.
  return { id, ...s, fall: ['09', '10', '11'].includes(s.from.slice(5, 7)), why: hit?.[3] ?? null, url: hit?.[4] ?? null };
})).sort((a, b) => b.from.localeCompare(a.from));
console.log(`Sudden stops: ${stops.length}, ${stops.filter(s => s.fall).length} starting September to November`);
for (const s of stops) if (!s.back) console.log(`DARK NOW: ${INFO[s.id][0]} since ${s.from}`);
const data = JSON.stringify({ months, mills, map, recent, stops }).replace(/</g, '\\u003c');
fs.writeFileSync('detector.html', fs.readFileSync('detector.template.html', 'utf8').replace('/*DATA*/null', () => data));
console.log(`${new Date().toISOString()} wrote detector.html; ${nights.length} saved nights in the last 90 days, latest ${latest}`);
for (const m of mills) if (m.rules[50].now !== null && m.rules[50].now < 50) console.log(`LOW NOW: ${m.name} at ${m.rules[50].now}% of normal`);
if (feedError) { console.error(`NASA feed failed: ${feedError}`); process.exitCode = 1; }
