// The palace and the chapel.
import { Geo } from '../geo.js';
import { ST, stoneWall } from '../kit.js';
import { parapet } from './civic.js';

const stub = (seed, w, h, d) => () => {
  const g = new Geo(seed);
  g.stage(ST.walls);
  stoneWall(g, 0, 0, 0, w, h, d, { size: 1.2 });
  g.stage(ST.upper);
  parapet(g, 0, h, 0, w + 0.06, d + 0.06, {});
  return { parts: g.build({ grime: 0.25 }), height: h + 0.3, smoke: null };
};
export const palace = stub(321, 3.6, 1.6, 2.4);
export const chapel = stub(322, 1.5, 1.4, 1.7);
