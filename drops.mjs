// Finds long drops: months when a mill's heat is far below its own normal.
import assert from 'node:assert';

const BACK = 0.75; // an alert ends when heat is back above 75% of normal
export const median = a => { const b = [...a].sort((x, y) => x - y), h = b.length >> 1; return b.length % 2 ? b[h] : (b[h - 1] + b[h]) / 2; };

// level[i] = mill heat per visible night over 3 months, divided by the typical mill. Null when it was seen on too few nights.
// Heat is compared with the last 12 months and with the same season in earlier years, and only counts as low if both say so.
// Months under an alert are left out of both, so a long shutdown never becomes the new normal.
export function detect(level, limit) {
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
