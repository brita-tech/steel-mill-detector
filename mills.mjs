// Each mill: name, place, and a box (west, south, east, north) around its hot spots.
const LIST = {
  gary: ["Gary Works", "Gary, Indiana", [-87.4, 41.59, -87.28, 41.65]],
  indianaHarbor: ["Indiana Harbor", "East Chicago, Indiana", [-87.48, 41.65, -87.41, 41.7]],
  burnsHarbor: ["Burns Harbor", "Burns Harbor, Indiana", [-87.16, 41.61, -87.1, 41.66]],
  cleveland: ["Cleveland Works", "Cleveland, Ohio", [-81.7, 41.445, -81.65, 41.49]],
  middletown: ["Middletown Works", "Middletown, Ohio", [-84.42, 39.46, -84.34, 39.51]],
  graniteCity: ["Granite City Works", "Granite City, Illinois", [-90.16, 38.68, -90.12, 38.705]],
  braddock: ["Edgar Thomson", "Braddock, Pennsylvania", [-79.875, 40.38, -79.84, 40.41]],
  dearborn: ["Dearborn Works", "Dearborn, Michigan", [-83.19, 42.285, -83.14, 42.32]],
  butler: ["Butler", "Butler, Indiana", [-84.95, 41.35, -84.9, 41.39]],
  crawfordsville: ["Crawfordsville", "Crawfordsville, Indiana", [-86.86, 39.96, -86.82, 39.99]],
  berkeley: ["Berkeley", "Huger, South Carolina", [-79.91, 32.99, -79.86, 33.03]],
  decatur: ["Decatur", "Decatur, Alabama", [-87.11, 34.62, -87.07, 34.66]],
  columbus: ["Columbus", "Columbus, Mississippi", [-88.6, 33.43, -88.55, 33.46]],
  osceola: ["Big River", "Osceola, Arkansas", [-89.955, 35.63, -89.92, 35.66]],
  hickman: ["Hickman", "Blytheville, Arkansas", [-89.75, 35.92, -89.7, 35.96]],
  delta: ["North Star", "Delta, Ohio", [-84.07, 41.55, -84.03, 41.585]],
  sinton: ["Sinton", "Sinton, Texas", [-97.465, 28.045, -97.425, 28.075]],
  // Added later from EPA's list of steel plants, keeping those hot on at least 900 nights since 2021.
  yamato: ["Nucor-Yamato", "Blytheville, Arkansas", [-89.802, 35.874, -89.758, 35.91]],
  axis: ["SSAB Alabama", "Axis, Alabama", [-88.037, 30.922, -87.993, 30.958]],
  calvert: ["Calvert (two mills)", "Calvert, Alabama", [-88.012, 31.134, -87.968, 31.17]],
  midlothian: ["Midlothian", "Midlothian, Texas", [-97.062, 32.438, -97.018, 32.474]],
  flowood: ["Nucor Jackson", "Flowood, Mississippi", [-90.157, 32.294, -90.113, 32.33]],
  seguin: ["CMC Texas", "Seguin, Texas", [-98.057, 29.558, -98.013, 29.594]],
  jewett: ["Nucor Texas", "Jewett, Texas", [-96.192, 31.334, -96.148, 31.37]],
  muscatine: ["SSAB Iowa", "Muscatine, Iowa", [-90.847, 41.466, -90.803, 41.502]],
  tuscaloosa: ["Nucor Tuscaloosa", "Tuscaloosa, Alabama", [-87.532, 33.218, -87.488, 33.254]],
  knoxville: ["CMC Tennessee", "Knoxville, Tennessee", [-83.977, 35.962, -83.933, 35.998]],
  memphis: ["Nucor Memphis", "Memphis, Tennessee", [-90.187, 35.026, -90.143, 35.062]],
  hertford: ["Nucor Hertford", "Cofield, North Carolina", [-76.827, 36.338, -76.783, 36.374]],
  birminghamNucor: ["Nucor Birmingham", "Birmingham, Alabama", [-86.827, 33.526, -86.783, 33.562]],
  birminghamCmc: ["CMC Alabama", "Birmingham, Alabama", [-86.782, 33.518, -86.738, 33.554]],
  roanoke: ["Roanoke", "Roanoke, Virginia", [-80.022, 37.254, -79.978, 37.29]],
  kankakee: ["Nucor Kankakee", "Bourbonnais, Illinois", [-87.882, 41.162, -87.838, 41.198]],
  vinton: ["Vinton", "Vinton, Texas", [-106.607, 31.95, -106.563, 31.986]],
  pueblo: ["Rocky Mountain Steel", "Pueblo, Colorado", [-104.632, 38.222, -104.588, 38.258]],
  darlington: ["Nucor Darlington", "Darlington, South Carolina", [-79.912, 34.358, -79.868, 34.394]],
  pittsboro: ["Pittsboro", "Pittsboro, Indiana", [-86.507, 39.858, -86.463, 39.894]],
  jacksonTn: ["Gerdau Jackson", "Jackson, Tennessee", [-88.832, 35.71, -88.788, 35.746]],
  norfolk: ["Nucor Nebraska", "Norfolk, Nebraska", [-97.387, 42.066, -97.343, 42.102]],
  gallatin: ["Nucor Gallatin", "Ghent, Kentucky", [-85.022, 38.746, -84.978, 38.782]],
  cartersville: ["Gerdau Cartersville", "Cartersville, Georgia", [-84.822, 34.222, -84.778, 34.258]],
  canton: ["TimkenSteel Faircrest", "Canton, Ohio", [-81.457, 40.738, -81.413, 40.774]],
};
export const MILLS = Object.fromEntries(Object.entries(LIST).map(([id, [, , box]]) => [id, box]));
export const INFO = Object.fromEntries(Object.entries(LIST).map(([id, [name, place]]) => [id, [name, place]]));
export const names = Object.keys(MILLS);
export const millAt = (lat, lon) => names.find(m => { const [w, s, e, n] = MILLS[m]; return lon >= w && lon <= e && lat >= s && lat <= n; });

// Sorts raw night hot spots into heat at each mill, plus the nights when each mill's area was clearly visible.
// A night counts as visible when at least 2 hot spots showed up nearby (within about 50 km) but outside the mill.
export function collect(mills = MILLS) {
  const names = Object.keys(mills);
  const spots = [], nearby = new Map();
  return {
    add(lat, lon, date, mw) {
      for (const m of names) {
        const [w, s, e, n] = mills[m];
        if (lat < s - 0.5 || lat > n + 0.5 || lon < w - 0.6 || lon > e + 0.6) continue;
        if (lat >= s && lat <= n && lon >= w && lon <= e) spots.push([m, date, mw]);
        else nearby.set(`${m} ${date}`, (nearby.get(`${m} ${date}`) ?? 0) + 1);
      }
    },
    result: () => ({ spots, clear: [...nearby].filter(([, count]) => count >= 2).map(([k]) => k.split(' ')) }),
  };
}
