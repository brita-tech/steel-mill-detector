// Downloads any nights missing from the saved nights since January 2026, using the free NASA key in nasa-key.txt.
import fs from 'node:fs';
import { collect } from './mills.mjs';

const KEY_FILE = 'nasa-key.txt';
const API = 'https://firms.modaps.eosdis.nasa.gov/api';
const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);

// mills: every mill to collect. groups: the same mills split into areas small enough to request.
export async function fillGaps(saved, mills, groups) {
  if (!fs.existsSync(KEY_FILE)) return 0;
  const key = fs.readFileSync(KEY_FILE, 'utf8').trim();
  const have = new Set(saved.nights);
  const missing = [];
  for (let d = '2026-01-01'; d < saved.nights.at(-1); d = addDays(d, 1)) if (!have.has(d)) missing.push(d);
  if (!missing.length) return 0;

  async function csv(path) {
    for (let i = 0; ; i++) {
      try {
        const r = await fetch(`${API}/${path}`, { signal: AbortSignal.timeout(30000) });
        const text = await r.text();
        if (!r.ok || !/^(latitude|data_id),/.test(text)) throw new Error(`NASA key service answered ${r.status}: ${text.slice(0, 80)}`);
        const [head, ...rows] = text.trim().split(/\r?\n/).map(l => l.split(','));
        return rows.map(r => Object.fromEntries(head.map((h, j) => [h, r[j]])));
      } catch (e) {
        if (i === 2) throw new Error(e.message.replaceAll(key, '[key]'));
        await new Promise(res => setTimeout(res, 2000 * (i + 1)));
      }
    }
  }

  const areas = groups.map(boxes => [Math.min(...boxes.map(b => b[0])) - 0.6, Math.min(...boxes.map(b => b[1])) - 0.5, Math.max(...boxes.map(b => b[2])) + 0.6, Math.max(...boxes.map(b => b[3])) + 0.5].map(v => v.toFixed(3)).join());
  const range = Object.fromEntries((await csv(`data_availability/csv/${key}/ALL`)).map(s => [s.data_id, s]));
  const jobs = [];
  for (const sat of ['VIIRS_NOAA20', 'VIIRS_NOAA21']) { // the same two satellites as the weekly feed
    const final = range[`${sat}_SP`].max_date; // checked data up to here, quick data after
    for (const [source, days] of [[`${sat}_SP`, missing.filter(d => d <= final)], [`${sat}_NRT`, missing.filter(d => d > final)]]) {
      let until = '';
      for (const d of days) if (d >= until) { for (const area of areas) jobs.push({ source, area, start: d, last: days.at(-1) }); until = addDays(d, 5); } // 5 days is NASA's limit per request
    }
  }
  const wanted = new Set(missing), found = new Set(), collected = collect(mills);
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let j; (j = jobs.pop());) for (const r of await csv(`area/csv/${key}/${j.source}/${j.area}/5/${j.start}`)) {
      if (r.daynight !== 'N' || !wanted.has(r.acq_date) || r.acq_date > j.last) continue;
      found.add(r.acq_date);
      collected.add(+r.latitude, +r.longitude, r.acq_date, +r.frp);
    }
  }));
  const { spots, clear } = collected.result();
  saved.nights = [...saved.nights, ...found].sort();
  saved.clear = [...saved.clear, ...clear].sort((a, b) => a[1].localeCompare(b[1]));
  saved.spots = [...saved.spots, ...spots].sort((a, b) => a[1].localeCompare(b[1]));
  return found.size;
}
