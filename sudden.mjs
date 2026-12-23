// Finds sudden stops: a mill that is normally hot but shows nothing for 4 visible nights in a row.
import assert from 'node:assert';

const NEED = 4; // dark nights in a row
const USUAL = 0.8; // the mill must have been hot on at least 80% of its previous 60 visible nights

// spots: [mill, date, megawatts]; clear: [mill, date] for nights when the area around the mill was visible.
export function suddenStops(mill, spots, clear) {
  const hot = new Set(spots.filter(s => s[0] === mill && s[2] > 0).map(s => s[1]));
  const nights = [...new Set([...hot, ...clear.filter(c => c[0] === mill).map(c => c[1])])].sort();
  const stops = [];
  let dark = 0, open = null;
  nights.forEach((d, i) => {
    if (hot.has(d)) { if (open) open.back = d; open = null; dark = 0; return; }
    dark++;
    if (open) { open.nights = dark; return; }
    const before = nights.slice(Math.max(0, i - NEED - 59), i - NEED + 1);
    if (dark === NEED && before.length === 60 && before.filter(x => hot.has(x)).length / 60 >= USUAL) {
      stops.push(open = { from: nights[i - NEED + 1], found: d, back: null, nights: dark });
    }
  });
  return stops;
}
{
  const day = i => new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10);
  const all = Array.from({ length: 80 }, (_, i) => ['m', day(i)]);
  const hotExcept = (a, b) => all.filter((_, i) => i < a || i >= b).map(([m, d]) => [m, d, 5]);
  assert.deepEqual(suddenStops('m', hotExcept(65, 70), all), [{ from: day(65), found: day(68), back: day(70), nights: 5 }]);
  assert.deepEqual(suddenStops('m', hotExcept(65, 68), all), []); // 3 dark nights is not enough
  assert.deepEqual(suddenStops('m', hotExcept(65, 75), all.filter((_, i) => i < 65 || i >= 75)), []); // clouds are not a stop
}
