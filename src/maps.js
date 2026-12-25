// The two worlds. Everything that differs between them and is not raw data lives here.
import { G } from './grid.js';
export const MAPS = {
  skarvind: { id: 'skarvind', name: 'Skarvind', sub: '41 kilometres of fjords, mountains and small runways. Go anywhere.', note: 'Fjords, snowy peaks, a volcano', real: false, pre: '',
    start: (() => { const [x, z] = G(112, 1121); return { x, z, y: 165, hdg: 1.60 }; })(), hello: ['Skarfjord ahead', 'Fly under the bridge if you dare'], bio: [500, 1250, 620, 1050], rock: 0.34,
    demo: [[175, 1123, 150], [262, 1133, 170], [390, 1160, 190], [505, 1188, 260], [600, 1105, 420], [700, 1040, 330], [762, 925, 260], [800, 818, 300], [905, 738, 330], [1060, 735, 360], [1190, 800, 330], [1130, 960, 320], [985, 1085, 220], [860, 1110, 260], [700, 1090, 420], [560, 1060, 520], [380, 1000, 420], [200, 1010, 300], [110, 1080, 220]].map(([i, j, y]) => { const [x, z] = G(i, j); return { x, z, y }; }) },
  miskolc: { id: 'miskolc', name: 'Miskolc', sub: 'The real city, the Bükk and 41 kilometres around them, from map and satellite data.', note: 'The real city and the Bükk', real: true, pre: 'm_',
    start: { x: 7900, z: -2050, y: 330, hdg: -1.43 }, hello: ['Miskolc ahead', 'The Avas tower is on the hill to the left'], bio: [5000, 6000, 900, 1700], rock: 0,
    demo: [[6400, -1700, 330], [3400, -1500, 330], [700, -900, 320], [-1900, -500, 330], [-3700, -300, 340], [-6200, -1300, 480], [-8300, -1100, 560], [-10400, -2700, 760], [-13800, -2300, 1010], [-17300, -300, 1080], [-16200, 3900, 1000], [-11800, 4900, 900], [-7400, 2900, 800], [-2600, 2900, 520], [1100, 3300, 340], [3600, 2200, 330], [6200, 4600, 290], [8600, 9600, 280], [11800, 7000, 280], [10800, 1500, 290], [8800, -1400, 300]].map(([x, z, y]) => ({ x, z, y })) },
};
export const mapOf = (id) => MAPS[id] || MAPS.skarvind;
