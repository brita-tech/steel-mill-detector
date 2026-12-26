// Flags steel mills whose night heat drops far below normal, and writes detector.html. Run: node detector.mjs
// Needs mills-hotspots.json (from more-mills.mjs) and overseas-hotspots.json (from overseas.mjs). Every run also saves NASA's latest week and refreshes the live readings.
import assert from 'node:assert';
import fs from 'node:fs';
import { detect, median } from './drops.mjs';
import { fillGaps } from './fill-gaps.mjs';
import { collect, FAR_INFO, FAR_MILLS, INFO as US_INFO, MILLS } from './mills.mjs';
import { notify } from './notify.mjs';
import { suddenStops } from './sudden.mjs';

// Each set of mills is judged only against its own set, because weather and seasons differ.
const SETS = [
  { mills: MILLS, past: 'mills-hotspots.json', file: 'saved-nights.json', feeds: ['USA_contiguous_and_Hawaii'] },
  { mills: FAR_MILLS, past: 'overseas-hotspots.json', file: 'overseas-nights.json', feeds: ['Europe', 'Russia_Asia'] },
];
const INFO = { ...Object.fromEntries(Object.entries(US_INFO).map(([id, [name, place]]) => [id, [name, place, 'us']])), ...FAR_INFO };
const ALL = { ...MILLS, ...FAR_MILLS };
// Sites that stopped making iron for good. Shown as closed, not as an alert.
const CLOSED = { portTalbot: '2024-09-30', keihin: '2023-09-16' };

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
  ['portTalbot', '2024-07', '2024-12', 'Both furnaces closed, July and September 2024', 'https://www.rte.ie/news/business/2024/0930/1472685-last-blast-furnace-shuts-down-at-port-talbot-in-wales'],
  ['keihin', '2023-09', '2023-12', 'Furnace closed September 16, 2023', 'https://gmk.center/en/news/japans-jfe-steel-stopped-blast-furnace-production-at-the-keihin-steel-plant/amp/'],
  ['kashima', '2025-03', '2025-08', 'One of two furnaces closed in March 2025', 'https://steelwatch.org/press-releases/nippon-steels-latest-coal-based-blast-furnace-closure-highlights-its-lack-of-tangible-green-transformation-plans/'],
  ['kosice', '2022-09', '2023-03', 'Two of three furnaces idled in late 2022', 'https://eurometal.net/slovakias-us-steel-kosice-temporarily-idles-a-second-blast-furnace/'],
  ['taranto', '2024-01', '2024-10', 'Whole plant stopped in May 2024', 'https://steelorbis.com/steel-news/latest-news/acciaierie-ditalias-taranto-plant-shut-down-completely-for-first-time-ever-1340460.htm'],
  ['scunthorpe', '2023-09', '2023-12', 'Down to one furnace in September 2023', 'https://www.argusmedia.com/en/news-and-insights/latest-market-news/2490618-british-steel-production-glitch-sparks-delivery-delays'],
  ['dabrowa', '2022-09', '2023-01', 'Furnace No. 3 idled in fall 2022, restarted January 2023', 'https://www.steelorbis.com/steel-news/latest-news/arcelormittal-poland-restarts-bf-no-3-to-shut-down-bf-no-2-for-planned-overhaul-1274210.htm'],
  ['dabrowa', '2025-09', '2026-04', 'Furnace No. 3 idled in September 2025, restarted April 2026', 'https://www.steelorbis.com/steel-news/latest-news/arcelormittal-poland-restarts-blast-furnace-no3-at-dbrowa-grnicza-after-overhaul-1451526.htm'],
  ['chiba', '2022-09', '2023-01', 'Furnace rebuild, September 2022 to January 2023', 'https://www.aist.org/jfe-steel-starts-rebuilt-blast-furnace'],
  ['muroran', '2025-09', '2025-12', 'Slag leak in September 2025, then an explosion and fire on December 1', 'https://www.argusmedia.com/en/news-and-insights/latest-market-news/2760150-japan-s-nippon-steel-shuts-muroran-mill-because-of-fire'],
  ['dunaujvaros', '2022-09', '2023-03', 'Furnaces idled in 2022, one restarted in February 2023', 'https://gmk.center/en/news/dunafer-restarts-blast-furnace-amid-positive-market-trends/'],
  ['dunaujvaros', '2023-08', '2024-12', 'Last furnace shut down in 2023', 'https://eurometal.net/dunaferr-effectively-halts-steelmaking-in-hungary-with-closure-of-second-bf/'],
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
  ['portTalbot', '2024-09-30', '2024-12-31', 'Last furnace closed September 30, 2024', 'https://www.rte.ie/news/business/2024/0930/1472685-last-blast-furnace-shuts-down-at-port-talbot-in-wales'],
  ['keihin', '2023-09-16', '2023-10-31', 'Furnace closed September 16, 2023', 'https://gmk.center/en/news/japans-jfe-steel-stopped-blast-furnace-production-at-the-keihin-steel-plant/amp/'],
  ['galati', '2023-09-30', '2023-12-09', 'Furnace No. 5 stopped September 30 to December 9, 2023', 'https://gmk.center/en/news/liberty-galati-resumed-operation-of-blast-furnace-no-5-at-the-beginning-of-december/'],
  ['muroran', '2025-09-01', '2025-11-30', 'Slag leak in September 2025', 'https://www.argusmedia.com/en/news-and-insights/latest-market-news/2760150-japan-s-nippon-steel-shuts-muroran-mill-because-of-fire'],
];
// Outages reported since the scorecard began that the detector should have caught: [mill, first day, what happened, source].
const REPORTED = [
  ['burnsHarbor', '2026-12-18', 'Furnace C offline after a molten iron leak', 'https://www.steelorbis.com/steel-news/latest-news/cleveland-cliffs-blast-furnace-c-at-burns-harbor-remains-offline-after-molten-iron-leak-1499572.htm'],
];
const SCORE_FROM = '2026-12-24'; // the day the current rules were fixed

// NASA's open feed only holds about a week, so every run adds it to the saved nights, which cannot be downloaded again without a key.
const save = set => { fs.writeFileSync(set.file + '.tmp', JSON.stringify(set.saved)); fs.renameSync(set.file + '.tmp', set.file); }; // swap in one step so a crash cannot damage it
const feedErrors = [];
async function feed(dir, code, region) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(`https://firms.modaps.eosdis.nasa.gov/data/active_fire/${dir}/csv/${code}_VIIRS_C2_${region}_7d.csv`, { signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw new Error(`NASA feed ${r.status}`);
      const lines = (await r.text()).trim().split('\n').map(l => l.split(','));
      assert.equal(lines[0][5], 'acq_date');
      return lines.slice(1);
    } catch (e) {
      if (i === 2) throw e;
      await new Promise(done => setTimeout(done, [15000, 60000][i])); // the computer may have just woken up without Wi-Fi yet
    }
  }
}
async function update(set) {
  const { saved, mills } = set;
  const feeds = await Promise.all(set.feeds.flatMap(region => [feed('noaa-20-viirs-c2', 'J1', region), feed('noaa-21-viirs-c2', 'J2', region)]));
  // Today's satellite passes may not all be in yet, and half a night can make a running mill look dark. Wait for the day to end.
  const today = new Date().toISOString().slice(0, 10);
  const rows = feeds.flat().filter(c => c[12].trim() === 'N' && c[5] < today);
  assert(rows.length > 100, 'NASA feed looks empty');
  // NASA later corrects its first quick readings, so replace a night instead of adding to it.
  // The feed's oldest night may be cut short: it is only used if it has at least as many hot spots as the saved copy.
  const collected = collect(mills);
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
  save(set);
  const groups = Object.values(Object.groupBy(Object.keys(mills), id => INFO[id][2])).map(ids => ids.map(id => mills[id]));
  const filled = await fillGaps(saved, mills, groups);
  if (filled) { save(set); console.log(`Filled ${filled} missing nights in ${set.file}`); }
}
for (const set of SETS) set.saved = fs.existsSync(set.file) ? JSON.parse(fs.readFileSync(set.file)) : { nights: [], spots: [], clear: [] };
for (const set of SETS) try { await update(set); } catch (e) { feedErrors.push(`${set.file}: ${e.message}`); }
const saved = SETS[0].saved; // also keeps the scorecard and the list of notifications sent

// Outlines for the three maps, as plain lines. Each map is 662 by 440 units.
async function outlines(file, url) {
  if (!fs.existsSync(file)) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`Map outlines ${r.status}`);
    fs.writeFileSync(file, await r.text());
  }
  const { arcs, transform: { scale, translate } } = JSON.parse(fs.readFileSync(file));
  return arcs.map(arc => {
    let x = 0, y = 0;
    return arc.map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]);
  });
}
// west and north are the map's top left corner, zoom is units per degree of latitude, squeeze narrows longitude.
async function drawMap(label, file, url, west, north, zoom, squeeze) {
  const point = ([lon, lat]) => [Math.round((lon - west) * squeeze * zoom), Math.round((north - lat) * zoom)];
  const path = (await outlines(file, url)).map(arc => {
    const px = arc.map(point);
    if (!px.some(([x, y]) => x > -20 && x < 690 && y > -20 && y < 460)) return '';
    // Outlines that wrap around the far side of the globe jump the full width of the map, so lift the pen there.
    return px.map((p, i) => i && `${p}` === `${px[i - 1]}` ? '' : (!i || Math.abs(p[0] - px[i - 1][0]) > 500 ? 'M' : 'L') + p.join(' ')).join('');
  }).join('');
  return { label, path, at: ([w, s, e, n]) => point([(w + e) / 2, (s + n) / 2]) };
}
const WORLD = ['countries.json', 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json'];
const MAPS = {
  us: await drawMap('United States', 'states.json', 'https://cdn.jsdelivr.net/npm/us-atlas@3.0.1/states-10m.json', -107.6, 43.8, 25, 0.8),
  europe: await drawMap('Europe', ...WORLD, -28, 67.2, 15.4, 0.6),
  asia: await drawMap('East Asia', ...WORLD, 110, 44.6, 18.5, 0.82),
};

const months = [2021, 2022, 2023, 2024, 2025].flatMap(y => Array.from({ length: 12 }, (_, m) => `${y}-${String(m + 1).padStart(2, '0')}`));
// Add each later month that has at least 25 saved nights in every set, stopping at the first gap.
for (let y = 2026, m = 1; ; m === 12 ? (y++, m = 1) : m++) {
  const t = `${y}-${String(m).padStart(2, '0')}`;
  if (SETS.some(({ saved: { nights } }) => nights.filter(d => d.startsWith(t)).length < 25 || nights.at(-1).startsWith(t))) break;
  months.push(t);
}
const NEED = 28; // fewer visible nights than this, and a low reading may only mean clouds

function judge({ mills: boxes, past: pastFile, saved }) {
  const names = Object.keys(boxes);
  const past = JSON.parse(fs.readFileSync(pastFile));
  const allSpots = [...past.spots, ...saved.spots], allClear = [...past.clear, ...saved.clear];
  const heat = Object.fromEntries(names.map(m => [m, Array(months.length).fill(0)]));
  for (const [mill, date, mw] of allSpots) {
    const i = months.indexOf(date.slice(0, 7));
    if (i >= 0) heat[mill][i] += mw;
  }
  // Nights each mill could be seen at all: it was hot, or other hot spots nearby were visible.
  const seenNights = Object.fromEntries(names.map(m => [m, new Set()]));
  for (const [mill, date] of [...allSpots, ...allClear]) seenNights[mill].add(date);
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

  const mills = names.map(id => {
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
    return { id, name: INFO[id][0], place: INFO[id][1], region: INFO[id][2], xy: MAPS[INFO[id][2]].at(boxes[id]), closed: CLOSED[id] ?? null, rules, seen: seen[id], nights: recent && new Set(saved.spots.filter(s => s[0] === id && week.includes(s[1])).map(s => s[1])).size };
  });
  const stops = names.flatMap(id => suddenStops(id, allSpots, allClear).map(s => {
    const hit = STOPS.find(([m, from, to]) => m === id && s.from >= from && s.from <= to);
    return { id, ...s, season: INFO[id][2] === 'us' ? season(s) : null, why: hit?.[3] ?? null, url: hit?.[4] ?? null };
  }));
  return { mills, stops, recent };
}
const judged = SETS.map(judge);
const mills = judged.flatMap(j => j.mills), recent = judged[0].recent;
const stops = judged.flatMap(j => j.stops).sort((a, b) => b.from.localeCompare(a.from));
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
  save(SETS[0]);
}
const score = {
  from: SCORE_FROM,
  alerts: saved.alerts.map(a => { const now = current.find(c => same(a, c)); return { ...a, gone: !now, why: now?.why ?? null, url: now?.url ?? null }; }),
  reported: REPORTED.map(([id, from, what, url]) => ({ id, from, what, url, caught: saved.alerts.some(a => a.id === id && a.from >= from.slice(0, a.from.length)) })),
};
const data = JSON.stringify({ months, mills, maps: Object.fromEntries(Object.entries(MAPS).map(([id, m]) => [id, { path: m.path, label: m.label }])), recent, stops, score }).replace(/</g, '\\u003c');
fs.writeFileSync('detector.html', fs.readFileSync('detector.template.html', 'utf8').replace('/*DATA*/null', () => data));
console.log(`${new Date().toISOString()} wrote detector.html; ${recent.total} saved nights in the last 90 days, latest ${judged.map(j => j.recent.updated).join(' and ')}`);
for (const m of mills) if (!m.closed && m.rules[50].now !== null && m.rules[50].now < 50) console.log(`LOW NOW: ${m.name} at ${m.rules[50].now}% of normal`);
for (const s of stops) if (!s.back && !CLOSED[s.id]) console.log(`DARK NOW: ${INFO[s.id][0]} since ${s.from}`);
// Tell the user once about each mill that has newly gone dark.
const told = new Set(saved.told), recently = new Date(Date.now() - 21 * 864e5).toISOString().slice(0, 10);
const fresh = stops.filter(s => !s.back && s.found >= recently && !told.has(`${s.id} ${s.from}`));
if (fresh.length && notify(`${fresh.map(s => INFO[s.id][0]).join(', ')} went dark`, 'No heat seen for at least 4 clear nights. It could be planned maintenance. Click to open the page.')) {
  saved.told = [...told, ...fresh.map(s => `${s.id} ${s.from}`)];
  save(SETS[0]);
}
for (const e of feedErrors) { console.error(`NASA feed failed: ${e}`); process.exitCode = 1; }
