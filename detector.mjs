// Flags steel mills whose night heat drops far below normal, and writes detector.html. Run: node detector.mjs
// Needs mills-hotspots.json, which more-mills.mjs downloads. Every run also saves NASA's latest week and refreshes the live readings.
import assert from 'node:assert';
import fs from 'node:fs';
import { fillGaps } from './fill-gaps.mjs';
import { collect, INFO, MILLS, names } from './mills.mjs';
import { notify } from './notify.mjs';
import { suddenStops } from './sudden.mjs';

// Why an unconfirmed stop may have been planned. Mills usually do maintenance from September to November. From 2021 to 2026
// they were dark on 29% of visible nights from December 23 to 27, against 12% earlier in December.
function season({ from, found }) {
  const christmas = `${from.slice(0, 4)}-12-25`;
  if (['09', '10', '11'].includes(from.slice(5, 7))) return 'fall';
  return from >= `${from.slice(0, 4)}-12-15` && from <= christmas && found >= christmas ? 'holiday' : null;
}
assert.equal(season({ from: '2026-12-21', found: '2026-12-25' }), 'holiday');
assert.equal(season({ from: '2022-12-13', found: '2022-12-17' }), null); // over before Christmas
assert.equal(season({ from: '2024-10-01', found: '2024-10-05' }), 'fall');

// Changes confirmed in news reports. An alert that starts inside one of these spans counts as explained.
const EVENTS = [
  ['graniteCity', '2023-09', '2026-03', 'Furnace idled in fall 2023, restarted March 30, 2026', 'https://www.aist.org/u-s-steel-resumes-operations-on-granite-city-works%E2%80%99-blast-furnace-b'],
  ['dearborn', '2025-07', '2026-12', 'Furnace idled in July 2025', 'https://www.steelmarketupdate.com/2025/07/28/cliffs-confirms-cleveland-furnace-restart-dearborn-furnace-idling/'],
  ['cleveland', '2022-03', '2022-08', 'Furnace rebuild, March to August 2022', 'https://www.argusmedia.com/en/news-and-insights/latest-market-news/2301333-cliffs-cleveland-furnace-down-for-over-100-days'],
  ['cleveland', '2024-10', '2025-07', 'One furnace on standby from October 2024 to July 2025', 'https://www.steelmarketupdate.com/2025/03/25/cliffs-to-idle-dearborn-blast-furnace-and-restart-cleveland-furnace-by-july/'],
  ['gallatin', '2021-11', '2022-01', 'Planned expansion shutdown from November 23, 2021', 'https://www.steelmarketupdate.com/2021/10/21/nucor-slates-extended-outage-at-gallatin-ceo-sees-in-green-steel'],
];
// Short stops confirmed by a company or trade press: [mill, first day, last day, what happened, source].
const STOPS = [
  ['sinton', '2023-07-01', '2023-07-28', 'Breakdown of caster equipment. Announced July 7, 2023', 'https://www.sec.gov/Archives/edgar/data/1022671/000110465923079559/tm2320953d1_ex99-1.htm'],
  ['crawfordsville', '2026-10-01', '2026-10-31', 'Planned 14-day maintenance in October 2026', 'https://www.fastmarkets.com/insights/fall-winter-outages-to-take-out-1-mln-tons-of-hrc-in-us-market/'],
  ['osceola', '2026-10-01', '2026-10-31', 'Planned 10-day maintenance in October 2026', 'https://www.fastmarkets.com/insights/fall-winter-outages-to-take-out-1-mln-tons-of-hrc-in-us-market/'],
  ['dearborn', '2025-07-01', '2025-12-31', 'Furnace idled in July 2025', 'https://www.steelmarketupdate.com/2025/07/28/cliffs-confirms-cleveland-furnace-restart-dearborn-furnace-idling/'],
  ['gallatin', '2021-11-23', '2022-01-31', 'Planned expansion shutdown from November 23, 2021', 'https://www.steelmarketupdate.com/2021/10/21/nucor-slates-extended-outage-at-gallatin-ceo-sees-in-green-steel'],
  ['axis', '2021-11-15', '2021-12-31', 'Planned three-week maintenance, late November to December 2021', 'https://www.steelmarketupdate.com/2021/06/26/ssab-plans-three-week-outage-at-alabama-plate-mill-in-november'],
  ['muscatine', '2022-09-01', '2022-10-05', 'Planned maintenance, September to October 5, 2022', 'https://www.steelmarketupdate.com/2022/09/13/ssab-starts-maintenance-outage-at-iowa-plate-mill/'],
];
// Outages reported since the scorecard began that the detector should have caught: [mill, first day, what happened, source].
const REPORTED = [
  ['burnsHarbor', '2026-12-18', 'Furnace C offline after a molten iron leak', 'https://www.steelorbis.com/steel-news/latest-news/cleveland-cliffs-blast-furnace-c-at-burns-harbor-remains-offline-after-molten-iron-leak-1499572.htm'],
];
const SCORE_FROM = '2026-12-24'; // the day the current rules were fixed
const BACK = 0.75; // an alert ends when heat is back above 75% of normal
const median = a => { const b = [...a].sort((x, y) => x - y), h = b.length >> 1; return b.length % 2 ? b[h] : (b[h - 1] + b[h]) / 2; };

// level[i] = mill heat per visible night over 3 months, divided by the typical mill. Null when it was seen on too few nights.
// Heat is compared with the last 12 months and with the same season in earlier years, and only counts as low if both say so.
// Months under an alert are left out of both, so a long shutdown never becomes the new normal.
function detect(level, limit) {
  const normal = [], ratio = [], alerts = [];
  let open = null;
  const compare = (v, i) => {
    if (v === null || normal.length < 10) return null;
    const season = normal.filter(j => i - j >= 9 && [0, 1, 11].includes((i - j) % 12));
    const usual = [normal.slice(-12), ...(season.length >= 2 ? [season] : [])].map(js => median(js.map(j => level[j])));
    return v / Math.min(...usual);
  };
  level.forEach((v, i) => {
    const r = compare(v, i);
    ratio.push(r);
    if (r !== null && !open && r < limit) alerts.push(open = { start: i, end: null });
    else if (r !== null && open && r > BACK) { open.end = i; open = null; }
    if (v > 0 && !open) normal.push(i);
  });
  return { ratio, alerts, compare };
}
{
  const up = Array(12).fill(1);
  const { alerts } = detect([...up, ...Array(20).fill(0.1), 1, 1], 0.4);
  assert.deepEqual(alerts, [{ start: 12, end: 32 }]);
  assert.deepEqual(detect([...up, 0.6, 1], 0.4).alerts, []);
  assert.equal(detect([...Array(12).fill(1), 0.6, 0.6, 0.6, ...Array(9).fill(1.6), 0.6], 0.5).alerts.length, 0); // a dip that comes back every winter is normal
  assert.equal(detect([...up, null, 0.1], 0.4).alerts[0].start, 13); // a month too cloudy to judge is skipped
}

// NASA's open feed only holds about a week, so every run adds it to saved-nights.json, which cannot be downloaded again.
const SAVED = 'saved-nights.json';
const saved = fs.existsSync(SAVED) ? JSON.parse(fs.readFileSync(SAVED)) : { nights: [], spots: [], clear: [] };
const save = () => { fs.writeFileSync(SAVED + '.tmp', JSON.stringify(saved)); fs.renameSync(SAVED + '.tmp', SAVED); }; // swap in one step so a crash cannot damage it
let feedError = null;
async function feed([dir, code]) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(`https://firms.modaps.eosdis.nasa.gov/data/active_fire/${dir}/csv/${code}_VIIRS_C2_USA_contiguous_and_Hawaii_7d.csv`, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(`NASA feed ${r.status}`);
      return (await r.text()).trim().split('\n').map(l => l.split(','));
    } catch (e) {
      if (i === 2) throw e;
      await new Promise(done => setTimeout(done, [15000, 60000][i])); // the computer may have just woken up without Wi-Fi yet
    }
  }
}
try {
  const feeds = await Promise.all([['noaa-20-viirs-c2', 'J1'], ['noaa-21-viirs-c2', 'J2']].map(feed));
  assert.equal(feeds[0][0][5], 'acq_date');
  // Today's satellite passes may not all be in yet, and half a night can make a running mill look dark. Wait for the day to end.
  const today = new Date().toISOString().slice(0, 10);
  const rows = feeds.flatMap(f => f.slice(1)).filter(c => c[12].trim() === 'N' && c[5] < today);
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
// Nights each mill could be seen at all: it was hot, or other hot spots nearby were visible.
const seenNights = Object.fromEntries(names.map(m => [m, new Set()]));
for (const [mill, date] of [...allSpots, ...allClear]) seenNights[mill].add(date);
const NEED = 28; // fewer visible nights than this, and a low reading may only mean clouds
const perNight = (mw, count) => count < NEED ? null : mw / count;
const typical = (m, of) => median(names.filter(o => o !== m).map(of).filter(v => v !== null));
const visible = Object.fromEntries(names.map(m => [m, Array(months.length).fill(0)]));
for (const m of names) for (const d of seenNights[m]) if (months.includes(d.slice(0, 7))) visible[m][months.indexOf(d.slice(0, 7))]++;
const sum3 = (a, i) => a[i] + a[i - 1] + a[i - 2];
const three = (m, i) => perNight(sum3(heat[m], i), sum3(visible[m], i));
const level = m => months.map((_, i) => i < 2 || three(m, i) === null ? null : three(m, i) / typical(m, o => three(o, i)));

// Live reading: heat over the saved nights in the last 90 days, once there are at least 28 of them.
const latest = saved.nights.at(-1) ?? null;
const since = latest && new Date(Date.parse(latest) - 89 * 864e5).toISOString().slice(0, 10);
const nights = saved.nights.filter(d => d >= since);
const liveHeat = Object.fromEntries(names.map(m => [m, saved.spots.filter(s => s[0] === m && s[1] >= since).reduce((t, s) => t + s[2], 0)]));
const seen = Object.fromEntries(names.map(m => [m, [...seenNights[m]].filter(d => d >= since).length]));
const livePerNight = m => perNight(liveHeat[m], seen[m]);
const liveLevel = m => nights.length < NEED || livePerNight(m) === null ? null : livePerNight(m) / typical(m, livePerNight);
const liveMonth = latest && (latest.slice(0, 4) - 2021) * 12 + +latest.slice(5, 7) - 1; // same numbering as months
const week = saved.nights.slice(-7);
const recent = latest && { updated: latest, total: nights.length, need: NEED, of: week.length };

// State outlines for the map, as plain lines.
if (!fs.existsSync('states.json')) {
  const r = await fetch('https://cdn.jsdelivr.net/npm/us-atlas@3.0.1/states-10m.json');
  if (!r.ok) throw new Error(`State outlines ${r.status}`);
  fs.writeFileSync('states.json', await r.text());
}
const topo = JSON.parse(fs.readFileSync('states.json'));
const point = (lon, lat) => [(lon + 108) * 0.8 * 25, (44 - lat) * 25];
const { scale, translate } = topo.transform;
const map = topo.arcs.map(arc => {
  let x = 0, y = 0;
  const pts = arc.map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]);
  if (!pts.some(([lon, lat]) => lon > -109 && lon < -73 && lat > 25 && lat < 45)) return '';
  const px = pts.map(([lon, lat]) => point(lon, lat).map(Math.round).join(' '));
  return 'M' + px.filter((p, i) => p !== px[i - 1]).join('L');
}).join('');

const mills = names.map(id => {
  const [w, s, e, n] = MILLS[id];
  const l = level(id);
  const rules = Object.fromEntries([40, 50].map(limit => {
    const { ratio, alerts, compare } = detect(l, limit / 100);
    const now = compare(liveLevel(id), liveMonth);
    return [limit, {
      now: now === null ? null : Math.round(100 * now),
      ratio: ratio.map(r => r === null ? null : Math.round(r * 100)),
      alerts: alerts.map(a => {
        const hit = EVENTS.find(([m, from, to]) => m === id && months[a.start] >= from && months[a.start] <= to);
        return { ...a, why: hit?.[3] ?? null, url: hit?.[4] ?? null };
      }),
    }];
  }));
  return { id, name: INFO[id][0], place: INFO[id][1], xy: point((w + e) / 2, (s + n) / 2).map(Math.round), rules, seen: seen[id], nights: recent && new Set(saved.spots.filter(s => s[0] === id && week.includes(s[1])).map(s => s[1])).size };
});
const stops = names.flatMap(id => suddenStops(id, allSpots, allClear).map(s => {
  const hit = STOPS.find(([m, from, to]) => m === id && s.from >= from && s.from <= to);
  return { id, ...s, season: season(s), why: hit?.[3] ?? null, url: hit?.[4] ?? null };
})).sort((a, b) => b.from.localeCompare(a.from));
// Scorecard: every alert since the rules were fixed is written down once and never removed, so later changes cannot hide a mistake.
const current = [
  ...stops.filter(s => s.found >= SCORE_FROM).map(s => ({ kind: 'stop', id: s.id, from: s.from, why: s.why, url: s.url })),
  ...mills.flatMap(m => m.rules[50].alerts.filter(a => months[a.start] >= SCORE_FROM.slice(0, 7)).map(a => ({ kind: 'drop', id: m.id, from: months[a.start], why: a.why, url: a.url }))),
];
const same = (a, b) => a.kind === b.kind && a.id === b.id && a.from === b.from;
saved.alerts ??= [];
const added = current.filter(c => !saved.alerts.some(a => same(a, c)));
if (added.length) {
  saved.alerts.push(...added.map(({ kind, id, from }) => ({ kind, id, from, recorded: new Date().toISOString().slice(0, 10) })));
  save();
}
const score = {
  from: SCORE_FROM,
  alerts: saved.alerts.map(a => { const now = current.find(c => same(a, c)); return { ...a, gone: !now, why: now?.why ?? null, url: now?.url ?? null }; }),
  reported: REPORTED.map(([id, from, what, url]) => ({ id, from, what, url, caught: saved.alerts.some(a => a.id === id && a.from >= from.slice(0, a.from.length)) })),
};
const data = JSON.stringify({ months, mills, map, recent, stops, score }).replace(/</g, '\\u003c');
fs.writeFileSync('detector.html', fs.readFileSync('detector.template.html', 'utf8').replace('/*DATA*/null', () => data));
console.log(`${new Date().toISOString()} wrote detector.html; ${nights.length} saved nights in the last 90 days, latest ${latest}`);
for (const m of mills) if (m.rules[50].now !== null && m.rules[50].now < 50) console.log(`LOW NOW: ${m.name} at ${m.rules[50].now}% of normal`);
for (const s of stops) if (!s.back) console.log(`DARK NOW: ${INFO[s.id][0]} since ${s.from}`);
// Tell the user once about each mill that has newly gone dark.
const told = new Set(saved.told), fresh = stops.filter(s => !s.back && !told.has(`${s.id} ${s.from}`));
if (fresh.length && notify(`${fresh.map(s => INFO[s.id][0]).join(', ')} went dark`, 'No heat seen for at least 4 clear nights. It could be planned maintenance. Click to open the page.')) {
  saved.told = [...told, ...fresh.map(s => `${s.id} ${s.from}`)];
  save();
}
if (feedError) { console.error(`NASA feed failed: ${feedError}`); process.exitCode = 1; }
