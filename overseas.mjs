// Do the US rules work on mills overseas? Runs them unchanged on 18 mills in Europe and Japan, 2021 to 2025.
// Run: node overseas.mjs   (first run downloads about 400 MB from NASA and keeps only rows near the mills)
import assert from 'node:assert';
import fs from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { detect, median } from './drops.mjs';
import { collect } from './mills.mjs';
import { suddenStops } from './sudden.mjs';

const CACHE = 'overseas-hotspots.json';
const COUNTRIES = ['United_Kingdom', 'Netherlands', 'Japan', 'Germany', 'France', 'Italy', 'Slovakia', 'Austria', 'Spain'];
const YEARS = [2021, 2022, 2023, 2024, 2025];
// Center of each steelworks. The box around it reaches about 3 km each way.
const SITES = {
  portTalbot: [51.58, -3.78], scunthorpe: [53.585, -0.61], ijmuiden: [52.475, 4.6], duisburg: [51.49, 6.73], salzgitter: [52.155, 10.41],
  bremen: [53.13, 8.69], dunkirk: [51.035, 2.3], fos: [43.435, 4.885], taranto: [40.52, 17.2], kosice: [48.615, 21.2], linz: [48.28, 14.33], gijon: [43.53, -5.73],
  keihin: [35.49, 139.73], kimitsu: [35.36, 139.87], kashima: [35.94, 140.69], fukuyama: [34.46, 133.45], kurashiki: [34.5, 133.74], oita: [33.26, 131.66],
};
// Mills where all iron furnaces closed for good: [mill, day, source].
const CLOSED = [
  ['portTalbot', '2024-09-30', 'https://www.rte.ie/news/business/2024/0930/1472685-last-blast-furnace-shuts-down-at-port-talbot-in-wales'],
  ['keihin', '2023-09-16', 'https://gmk.center/en/news/japans-jfe-steel-stopped-blast-furnace-production-at-the-keihin-steel-plant/amp/'],
];
const BOXES = Object.fromEntries(Object.entries(SITES).map(([m, [lat, lon]]) => {
  const wide = 0.027 / Math.cos(lat * Math.PI / 180);
  return [m, [lon - wide, lat - 0.027, lon + wide, lat + 0.027]];
}));
const names = Object.keys(SITES);

if (!fs.existsSync(CACHE)) {
  const collected = collect(BOXES);
  const jobs = COUNTRIES.flatMap(c => YEARS.flatMap(y => ['viirs-snpp', 'viirs-jpss1'].map(s => [s, y, c])));
  await Promise.all(Array.from({ length: 10 }, async () => {
    for (let j; (j = jobs.pop());) {
      const [sat, year, country] = j;
      const r = await fetch(`https://firms.modaps.eosdis.nasa.gov/data/country/${sat}/${year}/${sat}_${year}_${country}.csv`);
      if (!r.ok) throw new Error(`${r.status} for ${j}`);
      for await (const line of createInterface({ input: Readable.fromWeb(r.body) })) {
        const c = line.split(',');
        if (c[13] === 'N') collected.add(+c[0], +c[1], c[5], +c[12]);
      }
    }
  }));
  fs.writeFileSync(CACHE, JSON.stringify(collected.result()));
}
const { spots, clear } = JSON.parse(fs.readFileSync(CACHE));
const months = YEARS.flatMap(y => Array.from({ length: 12 }, (_, m) => `${y}-${String(m + 1).padStart(2, '0')}`));
const heat = Object.fromEntries(names.map(m => [m, Array(60).fill(0)])), visible = structuredClone(heat);
for (const [m, d, mw] of spots) heat[m][months.indexOf(d.slice(0, 7))] += mw;
const hot = Object.fromEntries(names.map(m => [m, new Set(spots.filter(s => s[0] === m).map(s => s[1]))]));
const seen = Object.fromEntries(names.map(m => [m, new Set([...hot[m], ...clear.filter(s => s[0] === m).map(s => s[1])])]));
for (const m of names) for (const d of seen[m]) visible[m][months.indexOf(d.slice(0, 7))]++;
const sum3 = (a, i) => a[i] + a[i - 1] + a[i - 2];
const three = (m, i) => sum3(visible[m], i) < 28 ? null : sum3(heat[m], i) / sum3(visible[m], i);
const level = m => months.map((_, i) => {
  if (i < 2 || three(m, i) === null) return null;
  const others = names.filter(o => o !== m).map(o => three(o, i)).filter(v => v !== null);
  return others.length < 3 ? null : three(m, i) / median(others);
});
const inYear = (set, y) => [...set].filter(d => d.startsWith(y)).length;
const table = {};
for (const m of names) {
  const drops = detect(level(m), 0.5).alerts, stops = suddenStops(m, spots, clear);
  table[m] = {
    'hot nights a year': Math.round(hot[m].size / 5), 'visible nights a year': Math.round(seen[m].size / 5),
    'months judged': level(m).filter(v => v !== null).length,
    'long drops': drops.map(a => `${months[a.start]} to ${a.end === null ? 'now' : months[a.end]}`).join(', '),
    'sudden stops': stops.length,
  };
}
console.table(table);
for (const [m, day] of CLOSED) {
  const stop = suddenStops(m, spots, clear).find(s => s.from >= day), drop = detect(level(m), 0.5).alerts.find(a => months[a.start] >= day.slice(0, 7));
  const rate = f => { const v = [...seen[m]].filter(f); return `${v.filter(d => hot[m].has(d)).length} of ${v.length}`; };
  assert(seen[m].size, m);
  console.log(`${m} closed ${day}: hot on ${rate(d => d < day)} visible nights before, ${rate(d => d > day)} after. Sudden stop: ${stop?.from ?? 'not flagged'}. Long drop: ${drop ? months[drop.start] : 'not flagged'}.`);
}
