// Does night heat at 17 US steel mills track steel output, and does it catch other known changes?
// Run: node more-mills.mjs   (first run streams about 420 MB from NASA and keeps only rows near the mills)
import assert from 'node:assert';
import fs from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { names, millAt } from './mills.mjs';

const CACHE = 'mills-hotspots.json';
const YEARS = [2021, 2022, 2023, 2024, 2025];
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const corr = (a, b) => {
  const [ma, mb] = [mean(a), mean(b)];
  const s = (x, mx, y, my) => x.reduce((t, v, i) => t + (v - mx) * (y[i] - my), 0);
  return s(a, ma, b, mb) / Math.sqrt(s(a, ma, a, ma) * s(b, mb, b, mb));
};
assert.equal(millAt(42.30, -83.16), 'dearborn');
assert(Math.abs(corr([1, 2, 3], [2, 4, 6]) - 1) < 1e-9);

async function load(sat, year) {
  const r = await fetch(`https://firms.modaps.eosdis.nasa.gov/data/country/${sat}/${year}/${sat}_${year}_United_States.csv`);
  if (!r.ok) throw new Error(`${r.status} for ${sat} ${year}`);
  const kept = [];
  let last = '';
  for await (const line of createInterface({ input: Readable.fromWeb(r.body) })) {
    const c = line.split(',');
    if (c[0] === 'latitude') continue;
    if (c[5] > last) last = c[5];
    const mill = c[13] === 'N' && millAt(+c[0], +c[1]);
    if (mill) kept.push([mill, c[5], +c[12]]);
  }
  assert(last >= `${year}-12-25`, `${sat} ${year} stops at ${last}`);
  return kept;
}
if (!fs.existsSync(CACHE)) {
  const parts = await Promise.all(['viirs-snpp', 'viirs-jpss1'].flatMap(s => YEARS.map(y => load(s, y))));
  fs.writeFileSync(CACHE, JSON.stringify(parts.flat()));
}
const spots = JSON.parse(fs.readFileSync(CACHE));
const csv = await (await fetch('https://fred.stlouisfed.org/graph/fredgraph.csv?id=IPG3311A2N&cosd=2021-01-01&coed=2025-12-31')).text();
const output = Object.fromEntries(csv.trim().split('\n').slice(1).map(l => [l.slice(0, 7), +l.split(',')[1]]));
const months = Object.keys(output).filter(m => m < '2026');
assert.equal(months.length, 60);

// Heat per mill per month, two ways: total, and average on nights it was seen (less affected by clouds).
const cell = {};
for (const [mill, date, mw] of spots) {
  const c = cell[`${mill} ${date.slice(0, 7)}`] ??= { mw: 0, nights: new Set() };
  c.mw += mw; c.nights.add(date);
}
const total = (m, t) => cell[`${m} ${t}`]?.mw ?? 0;
const perNight = (m, t) => { const c = cell[`${m} ${t}`]; return c ? c.mw / c.nights.size : 0; };

// 1. Industry test: change from the same month a year earlier, which removes seasons.
const yoy = f => months.slice(12).map((t, i) => Math.log(f(t) / f(months[i])));
const steel = yoy(t => output[t]);
const always = names.filter(m => m !== 'sinton'); // Sinton was still being built in 2021
const sets = { 'all 16 mills': always, 'without Granite City and Dearborn': always.filter(m => m !== 'graniteCity' && m !== 'dearborn') };
console.log('Link between yearly change in heat and in Federal Reserve steel output, 48 months (1 = perfect, 0 = none):');
const res = {};
for (const [label, set] of Object.entries(sets)) for (const [kind, f] of [['total heat', total], ['heat per seen night', perNight]]) {
  const heat = yoy(t => set.reduce((s, m) => s + f(m, t), 0));
  const r = corr(heat, steel);
  // Chance check: slide one series against the other; keeps each series' own slow drift.
  const shifted = steel.map((_, k) => corr(heat, steel.map((_, i) => steel[(i + k) % steel.length]))).slice(1);
  res[`${label}, ${kind}`] = { correlation: +r.toFixed(2), 'chance of this by luck': `${Math.round(100 * shifted.filter(x => x >= r).length / shifted.length)}%` };
}
console.table(res);

// 2. Second shutdown: Dearborn stopped mid-July 2025. Compare Aug-Dec 2025 with Aug-Dec 2024 at every mill.
const window = (m, y, f) => mean(['08', '09', '10', '11', '12'].map(x => f(m, `${y}-${x}`)));
console.log('Change in heat, Aug-Dec 2025 vs Aug-Dec 2024 (Dearborn furnace stopped July 2025, a Cleveland furnace restarted):');
console.table(Object.fromEntries(names.map(m => [m, {
  'total heat': Math.round(100 * (window(m, 2025, total) / window(m, 2024, total) - 1)),
  'per seen night': Math.round(100 * (window(m, 2025, perNight) / window(m, 2024, perNight) - 1)),
}]).sort((a, b) => a[1]['total heat'] - b[1]['total heat'])));

// 3. False alarms: how often does total heat halve year over year with no known cause?
console.log('Yearly heat by mill (thousand MW, sum of night readings):');
console.table(Object.fromEntries(names.map(m => [m, Object.fromEntries(YEARS.map(y => [y, +(months.filter(t => t.startsWith(y)).reduce((s, t) => s + total(m, t), 0) / 1000).toFixed(1)]))])));
