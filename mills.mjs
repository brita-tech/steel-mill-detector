// Boxes (west, south, east, north), set from where hot spots cluster, not from how they change over time.
export const MILLS = {
  gary: [-87.40, 41.59, -87.28, 41.65], indianaHarbor: [-87.48, 41.65, -87.41, 41.70],
  burnsHarbor: [-87.16, 41.61, -87.10, 41.66], cleveland: [-81.70, 41.445, -81.65, 41.49],
  middletown: [-84.42, 39.46, -84.34, 39.51], graniteCity: [-90.16, 38.68, -90.12, 38.705],
  braddock: [-79.875, 40.38, -79.84, 40.41], dearborn: [-83.19, 42.285, -83.14, 42.32],
  butler: [-84.95, 41.35, -84.90, 41.39], crawfordsville: [-86.86, 39.96, -86.82, 39.99],
  berkeley: [-79.91, 32.99, -79.86, 33.03], decatur: [-87.11, 34.62, -87.07, 34.66],
  columbus: [-88.60, 33.43, -88.55, 33.46], osceola: [-89.955, 35.63, -89.92, 35.66],
  hickman: [-89.80, 35.88, -89.70, 35.96], delta: [-84.07, 41.55, -84.03, 41.585],
  sinton: [-97.465, 28.045, -97.425, 28.075],
};
export const names = Object.keys(MILLS);
export const millAt = (lat, lon) => names.find(m => { const [w, s, e, n] = MILLS[m]; return lon >= w && lon <= e && lat >= s && lat <= n; });

// Sorts raw night hot spots into heat at each mill, plus the nights when each mill's area was clearly visible.
// A night counts as visible when at least 2 hot spots showed up nearby (within about 50 km) but outside the mill.
export function collect() {
  const spots = [], nearby = new Map();
  return {
    add(lat, lon, date, mw) {
      for (const m of names) {
        const [w, s, e, n] = MILLS[m];
        if (lat < s - 0.5 || lat > n + 0.5 || lon < w - 0.6 || lon > e + 0.6) continue;
        if (lat >= s && lat <= n && lon >= w && lon <= e) spots.push([m, date, mw]);
        else nearby.set(`${m} ${date}`, (nearby.get(`${m} ${date}`) ?? 0) + 1);
      }
    },
    result: () => ({ spots, clear: [...nearby].filter(([, count]) => count >= 2).map(([k]) => k.split(' ')) }),
  };
}
