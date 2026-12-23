// Do NASA's night-time hot spots show when a steel mill was running? Run: node night-heat.mjs
// Streams about 420 MB from NASA FIRMS on the first run and keeps only the few rows near these mills.
import assert from 'node:assert';
import fs from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';

const CACHE = 'night-hotspots.json';
// Boxes (west, south, east, north). Granite City's furnace B idled autumn 2023; the others are comparison mills.
const MILLS = {
  graniteCity: [-90.16, 38.68, -90.12, 38.705],
  garyWorks: [-87.40, 41.59, -87.28, 41.65],
  burnsHarbor: [-87.16, 41.61, -87.10, 41.66],
  cleveland: [-81.70, 41.45, -81.65, 41.49],
};
const SATELLITES = ['viirs-snpp', 'viirs-jpss1'];
const YEARS = [2021, 2022, 2023, 2024, 2025]; // NASA has not published the 2026 yearly file yet
const HEADER = 'latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,instrument,confidence,version,bright_ti5,frp,daynight,type';

const millAt = (lat, lon) => Object.keys(MILLS).find(m => {
  const [w, s, e, n] = MILLS[m];
  return lon >= w && lon <= e && lat >= s && lat <= n;
});
assert.equal(millAt(38.695, -90.14), 'graniteCity');
assert.equal(millAt(38.695, -90.2), undefined);

async function load([sat, year]) {
  const r = await fetch(`https://firms.modaps.eosdis.nasa.gov/data/country/${sat}/${year}/${sat}_${year}_United_States.csv`);
  if (!r.ok) throw new Error(`${r.status} for ${sat} ${year}`);
  const kept = [];
  let lastDate = '', first = true;
  for await (const line of createInterface({ input: Readable.fromWeb(r.body) })) {
    if (first) { assert.equal(line.trim(), HEADER); first = false; continue; }
    const c = line.split(',');
    if (c[5] > lastDate) lastDate = c[5];
    const mill = c[13] === 'N' && millAt(+c[0], +c[1]);
    if (mill) kept.push({ mill, sat, date: c[5], lat: +c[0], lon: +c[1], mw: +c[12] });
  }
  assert(lastDate >= `${year}-12-25`, `${sat} ${year} stops at ${lastDate}`);
  return kept;
}

let spots;
if (fs.existsSync(CACHE)) spots = JSON.parse(fs.readFileSync(CACHE));
else {
  const queue = SATELLITES.flatMap(s => YEARS.map(y => [s, y]));
  spots = [];
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let job; (job = queue.pop());) spots.push(...await load(job));
  }));
  spots.sort((a, b) => a.date.localeCompare(b.date));
  fs.writeFileSync(CACHE, JSON.stringify(spots));
}

const quarters = YEARS.flatMap(y => [1, 2, 3, 4].map(q => `${y} Q${q}`));
const quarterOf = d => `${d.slice(0, 4)} Q${Math.ceil(+d.slice(5, 7) / 3)}`;
const table = pick => Object.fromEntries(quarters.map(q => [q, Object.fromEntries(Object.keys(MILLS).map(m => [m, pick(spots.filter(s => s.mill === m && quarterOf(s.date) === q))]))]));
console.log('Nights per quarter with at least one hot spot:');
console.table(table(rows => new Set(rows.map(r => r.date)).size));
console.log('Total heat given off per quarter (sum of megawatts):');
console.table(table(rows => Math.round(rows.reduce((t, r) => t + r.mw, 0))));

console.log('Where Granite City hot spots sit (rounded to 0.005 degrees), number of hot spots before vs during the idle:');
const where = {};
for (const s of spots.filter(s => s.mill === 'graniteCity')) {
  const phase = s.date < '2023-09-01' ? 'before' : s.date >= '2023-12-01' ? 'idle' : null;
  if (!phase) continue;
  const key = `${(Math.round(s.lat * 200) / 200).toFixed(3)}, ${(Math.round(s.lon * 200) / 200).toFixed(3)}`;
  (where[key] ??= { before: 0, idle: 0 })[phase]++;
}
console.table(Object.fromEntries(Object.entries(where).sort((a, b) => b[1].before + b[1].idle - a[1].before - a[1].idle).slice(0, 12)));

// Same calendar months (Dec-Aug) before and during the idle, so seasons match.
const perDay = (mill, from, to) => {
  const days = (new Date(to) - new Date(from)) / 864e5;
  return spots.filter(s => s.mill === mill && s.date >= from && s.date < to).reduce((t, s) => t + s.mw, 0) / days;
};
console.log('Average night heat per day (megawatts), December to August each time:');
console.table(Object.fromEntries(Object.keys(MILLS).map(m => {
  const [a, b, c, d] = [[2021, 2022], [2022, 2023], [2023, 2024], [2024, 2025]].map(([y, z]) => perDay(m, `${y}-12-01`, `${z}-09-01`));
  return [m, { '2021-22': +a.toFixed(1), '2022-23': +b.toFixed(1), '2023-24 (idle)': +c.toFixed(1), '2024-25 (idle)': +d.toFixed(1), change: `${Math.round(((c + d) / (a + b) - 1) * 100)}%` }];
})));
console.log('Granite City by month around the shutdown (megawatts per day):');
console.log([6, 7, 8, 9, 10, 11, 12].map(m => `2023-${m}: ${perDay('graniteCity', `2023-${String(m).padStart(2, 0)}-01`, m === 12 ? '2024-01-01' : `2023-${String(m + 1).padStart(2, 0)}-01`).toFixed(1)}`).join('  '));
