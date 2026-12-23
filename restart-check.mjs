// Did the heat return after the 30 March 2026 restart? Uses NASA MODIS (coarser, day and night, but covers 2026).
// Run: node restart-check.mjs
import fs from 'node:fs';
const API = 'https://planetarycomputer.microsoft.com/api';
const CACHE = 'modis-heat.json';
const MILLS = { graniteCity: [-90.16, 38.68, -90.12, 38.705], garyWorks: [-87.40, 41.59, -87.28, 41.65] };
const poly = ([w, s, e, n]) => ({ type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] });

async function getJson(url, body) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
      return await r.json();
    } catch (e) { if (i === 2) throw e; await new Promise(res => setTimeout(res, 1000 * (i + 1))); }
  }
}
async function items(mill, year) {
  const out = [];
  let body = { collections: ['modis-14A1-061'], intersects: poly(MILLS[mill]), datetime: `${year}-01-01/${year}-12-31`, limit: 100 };
  while (body) {
    const p = await getJson(`${API}/stac/v1/search`, body);
    out.push(...p.features.map(f => ({ mill, id: f.id, year: +f.id.split('.')[1].slice(1, 5), day: +f.id.split('.')[1].slice(5) })));
    body = p.links.find(l => l.rel === 'next')?.body;
  }
  return out.filter(o => o.year === year);
}
let rows;
if (fs.existsSync(CACHE)) rows = JSON.parse(fs.readFileSync(CACHE));
else {
  const all = (await Promise.all(Object.keys(MILLS).flatMap(m => [2023, 2024, 2025, 2026].map(y => items(m, y))))).flat();
  const queue = [...new Map(all.map(o => [o.mill + o.id, o])).values()];
  const total = queue.length, failed = [];
  rows = [];
  await Promise.all(Array.from({ length: 10 }, async () => {
    for (let o; (o = queue.pop());) {
      try {
        const r = await getJson(`${API}/data/v1/item/statistics?collection=modis-14A1-061&item=${o.id}&assets=MaxFRP`, { type: 'Feature', properties: {}, geometry: poly(MILLS[o.mill]) });
        const bands = Object.values(r.properties.statistics); // one band per day, 8 days per file
        rows.push({ ...o, days: bands.length, hotDays: bands.filter(b => b.max > 0).length, mw: bands.reduce((t, b) => t + Math.max(0, b.max) * 0.1, 0) });
      } catch (e) { failed.push(`${o.id}: ${e.message}`); }
    }
  }));
  console.log(`${total} files, ${failed.length} failed`, failed.slice(0, 2));
  if (failed.length > total * 0.05) throw new Error('Too many failures; not saving');
  fs.writeFileSync(CACHE, JSON.stringify(rows));
}
// Day 105 = mid-April, day 337 = early December: the part of the year after the restart that every year covers.
const table = {};
for (const m of Object.keys(MILLS)) for (const y of [2023, 2024, 2025, 2026]) {
  const r = rows.filter(o => o.mill === m && o.year === y && o.day >= 105 && o.day < 337 && !(y === 2023 && o.day >= 241));
  const days = r.reduce((t, o) => t + o.days, 0);
  table[`${m} ${y}${y === 2023 ? ' (to Aug, before idle)' : ''}`] = { days, 'days with a hot spot': `${(100 * r.reduce((t, o) => t + o.hotDays, 0) / days).toFixed(1)}%`, 'heat per day': +(r.reduce((t, o) => t + o.mw, 0) / days).toFixed(2) };
}
console.table(table);
