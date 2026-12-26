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

// Steelworks overseas: name, place, region, center. The box around each reaches about 3 km each way.
const FAR = {
  portTalbot: ['Port Talbot', 'Wales, UK', 'europe', 51.58, -3.78],
  scunthorpe: ['Scunthorpe', 'England, UK', 'europe', 53.585, -0.61],
  ijmuiden: ['IJmuiden', 'Netherlands', 'europe', 52.475, 4.6],
  duisburg: ['Duisburg', 'Germany', 'europe', 51.49, 6.73],
  salzgitter: ['Salzgitter', 'Germany', 'europe', 52.155, 10.41],
  bremen: ['Bremen', 'Germany', 'europe', 53.13, 8.69],
  dunkirk: ['Dunkirk', 'France', 'europe', 51.035, 2.3],
  fos: ['Fos-sur-Mer', 'France', 'europe', 43.435, 4.885],
  taranto: ['Taranto', 'Italy', 'europe', 40.52, 17.2],
  kosice: ['Košice', 'Slovakia', 'europe', 48.615, 21.2],
  linz: ['Linz', 'Austria', 'europe', 48.28, 14.33],
  gijon: ['Gijón', 'Spain', 'europe', 43.53, -5.73],
  keihin: ['Keihin', 'Kawasaki, Japan', 'asia', 35.49, 139.73],
  kimitsu: ['Kimitsu', 'Japan', 'asia', 35.36, 139.87],
  kashima: ['Kashima', 'Japan', 'asia', 35.94, 140.69],
  fukuyama: ['Fukuyama', 'Japan', 'asia', 34.46, 133.45],
  kurashiki: ['Kurashiki', 'Japan', 'asia', 34.5, 133.74],
  oita: ['Oita', 'Japan', 'asia', 33.26, 131.66],
  // Added after the first 18, as a check on mills the rules had never been run on.
  ghent: ['Ghent', 'Belgium', 'europe', 51.172, 3.81],
  raahe: ['Raahe', 'Finland', 'europe', 64.65, 24.425],
  oxelosund: ['Oxelösund', 'Sweden', 'europe', 58.677, 17.13],
  lulea: ['Luleå', 'Sweden', 'europe', 65.562, 22.22],
  dillingen: ['Dillingen', 'Germany', 'europe', 49.355, 6.745],
  eisenhuettenstadt: ['Eisenhüttenstadt', 'Germany', 'europe', 52.168, 14.625],
  huckingen: ['Huckingen', 'Duisburg, Germany', 'europe', 51.367, 6.705],
  trinec: ['Třinec', 'Czechia', 'europe', 49.685, 18.66],
  ostrava: ['Ostrava', 'Czechia', 'europe', 49.79, 18.32],
  dabrowa: ['Dąbrowa Górnicza', 'Poland', 'europe', 50.34, 19.315],
  galati: ['Galați', 'Romania', 'europe', 45.43, 27.97],
  dunaujvaros: ['Dunaújváros', 'Hungary', 'europe', 46.94, 18.94],
  smederevo: ['Smederevo', 'Serbia', 'europe', 44.605, 20.975],
  nagoya: ['Nagoya', 'Japan', 'asia', 35.03, 136.87],
  kakogawa: ['Kakogawa', 'Japan', 'asia', 34.72, 134.825],
  muroran: ['Muroran', 'Japan', 'asia', 42.343, 141.003],
  chiba: ['Chiba', 'Japan', 'asia', 35.575, 140.1],
  yawata: ['Yawata', 'Kitakyushu, Japan', 'asia', 33.93, 130.84],
  wakayama: ['Wakayama', 'Japan', 'asia', 34.237, 135.125],
  pohang: ['Pohang', 'South Korea', 'asia', 36.01, 129.39],
  dangjin: ['Dangjin', 'South Korea', 'asia', 36.985, 126.71],
  kaohsiung: ['Kaohsiung', 'Taiwan', 'asia', 22.543, 120.355],
};
export const FAR_MILLS = Object.fromEntries(Object.entries(FAR).map(([id, [, , , lat, lon]]) => {
  const wide = 0.027 / Math.cos(lat * Math.PI / 180);
  return [id, [lon - wide, lat - 0.027, lon + wide, lat + 0.027]];
}));
export const FAR_INFO = Object.fromEntries(Object.entries(FAR).map(([id, [name, place, region]]) => [id, [name, place, region]]));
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
