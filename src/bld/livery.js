// Whose colours a castle flies. The same walls, towers and keeps are raised by the settlement and by its enemy,
// and each is built once in either livery (see View.model): the builders read `LIV` as they go.
import { BLUE, GOLD } from '../kit.js';

export const LIVERIES = [
  { main: BLUE, trim: GOLD, alt: '#b8342a', roof: '#6c88c4', cloth: '#f4efe2' }, // the settlement: blue and gold, slate-blue spires
  { main: '#a8281f', trim: '#e9e4d6', alt: '#2a2622', roof: '#5a4a52', cloth: '#1e1b1a' }, // the enemy: red and bone, dark spires
];
export const LIV = { ...LIVERIES[0] };
export function setLivery(team = 0) { Object.assign(LIV, LIVERIES[team] || LIVERIES[0]); }
