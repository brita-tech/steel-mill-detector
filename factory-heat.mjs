// Can free Landsat heat data tell when a steel mill was running? Run: node factory-heat.mjs
// Test case: Granite City Works, IL. Blast furnace B idled autumn 2023, restarted 30 March 2026.
import assert from 'node:assert';
import fs from 'node:fs';

const API = 'https://planetarycomputer.microsoft.com/api';
const CACHE = 'granite-city.json';
// Boxes (west, south, east, north) drawn from a June 2023 image, before looking at any trend.
// shortcut: hand-drawn boxes, use mapped building outlines before adding more factories.
const BOXES = {
  millWest: [-90.1527, 38.6914, -90.1367, 38.6992],
  millEast: [-90.136, 38.6929, -90.1267, 38.6992], // may include a separately run coke plant
  placebo: [-90.1533, 38.6794, -90.138, 38.6903], // neighborhood south of the mill
  reference: [-90.1467, 38.7033, -90.1233, 38.7138], // neighborhood north of the mill
};
const ALL = [-90.1533, 38.6794, -90.1233, 38.7138];

const poly = ([w, s, e, n]) => ({ type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] });
const celsius = dn => dn * 0.00341802 + 149 - 273.15; // USGS Collection 2 scale factors
const isCloudy = qa => (qa & 0b11110) !== 0; // dilated cloud, cirrus, cloud, cloud shadow
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
assert(!isCloudy(21824) && isCloudy(22280));
assert(Math.abs(celsius(44000) - 26.24) < 0.01);

async function getJson(url, body) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return await r.json();
    } catch (e) {
      if (i === 2) throw e;
      await new Promise(res => setTimeout(res, 1000 * (i + 1)));
    }
  }
}

async function findScenes(year) {
  const found = [];
  let body = {
    collections: ['landsat-c2-l2'], intersects: poly(ALL), datetime: `${year}-01-01/${year}-12-31`, limit: 100,
    query: { 'eo:cloud_cover': { lt: 40 }, platform: { in: ['landsat-8', 'landsat-9'] } },
  };
  while (body) {
    const page = await getJson(`${API}/stac/v1/search`, body);
    found.push(...page.features.filter(f => f.assets.lwir11).map(f => ({ id: f.id, date: f.properties.datetime.slice(0, 10) })));
    body = page.links.find(l => l.rel === 'next')?.body;
  }
  return found;
}

async function measure({ id, date }) {
  const url = `${API}/data/v1/item/statistics?collection=landsat-c2-l2&item=${id}`;
  const feature = box => ({ type: 'Feature', properties: {}, geometry: poly(box) });
  const [qa, heat] = await Promise.all([
    getJson(`${url}&assets=qa_pixel&categorical=true`, feature(ALL)),
    getJson(`${url}&assets=lwir11`, { type: 'FeatureCollection', features: Object.values(BOXES).map(feature) }),
  ]);
  const [counts, values] = Object.values(qa.properties.statistics)[0].histogram;
  const total = counts.reduce((x, y) => x + y, 0);
  const cloudy = counts.reduce((sum, n, i) => sum + (isCloudy(values[i]) ? n : 0), 0) / total;
  const row = { id, date, cloudy };
  Object.keys(BOXES).forEach((name, i) => {
    const s = Object.values(heat.features[i].properties.statistics)[0];
    row[name] = { mean: celsius(s.mean), hot: celsius(s.percentile_98), valid: s.valid_percent };
  });
  return row;
}

let rows;
if (fs.existsSync(CACHE)) rows = JSON.parse(fs.readFileSync(CACHE));
else {
  const scenes = (await Promise.all([2021, 2022, 2023, 2024, 2025, 2026].map(findScenes))).flat();
  rows = [];
  const failed = [];
  const queue = [...scenes];
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let s; (s = queue.pop());) await measure(s).then(r => rows.push(r), e => failed.push(`${s.id}: ${e.message}`));
  }));
  console.log(`${scenes.length} scenes, ${failed.length} failed`, failed.slice(0, 3));
  if (failed.length > scenes.length * 0.05) throw new Error('Too many failures; not caching a partial result');
  rows.sort((a, b) => a.date.localeCompare(b.date));
  fs.writeFileSync(CACHE, JSON.stringify(rows));
}

const clear = rows.filter(r => r.cloudy < 0.05 && Object.keys(BOXES).every(b => r[b].valid > 95));
const PERIODS = {
  'before A (2021-Apr 2022)': ['2021-01-01', '2022-04-30'],
  'before B (May 2022-Aug 2023)': ['2022-05-01', '2023-08-31'],
  'idle (Dec 2023-Feb 2026)': ['2023-12-01', '2026-02-28'],
  'restarted (mid-Apr 2026 on)': ['2026-04-15', '2026-12-31'],
};
const inPeriod = p => clear.filter(r => r.date >= PERIODS[p][0] && r.date <= PERIODS[p][1]);
const SIGNALS = ['millWest', 'millEast', 'placebo'].flatMap(b => ['mean', 'hot'].map(k => [`${b}.${k}`, r => r[b][k] - r.reference[k]]));

console.log(`${clear.length} clear scenes of ${rows.length}. Degrees C warmer than the reference neighborhood:`);
console.table(Object.fromEntries(Object.keys(PERIODS).map(p => [p, { scenes: inPeriod(p).length, ...Object.fromEntries(SIGNALS.map(([n, f]) => [n, +mean(inPeriod(p).map(f)).toFixed(2)])) }])));

// Compare the same calendar months only, so summer is never compared with winter.
function sameMonthGap(a, b, f) {
  const gaps = [];
  for (let m = 1; m <= 12; m++) {
    const pick = rs => rs.filter(r => +r.date.slice(5, 7) === m).map(f);
    const [x, y] = [pick(a), pick(b)];
    if (x.length && y.length) gaps.push(mean(x) - mean(y));
  }
  const m = mean(gaps);
  const se = Math.sqrt(mean(gaps.map(g => (g - m) ** 2)) / (gaps.length - 1));
  return `${m.toFixed(2)} ± ${(2 * se).toFixed(2)} (${gaps.length} mo)`;
}
const [beforeA, beforeB, idle, restarted] = Object.keys(PERIODS).map(inPeriod);
console.log('Same-month difference, degrees C (± about 2 standard errors):');
console.table(Object.fromEntries(SIGNALS.map(([n, f]) => [n, {
  'running - idle': sameMonthGap([...beforeA, ...beforeB], idle, f),
  'restarted - idle': sameMonthGap(restarted, idle, f),
  'no-change check': sameMonthGap(beforeA, beforeB, f),
}])));
