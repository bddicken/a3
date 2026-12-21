// Siege engines: the catapult and the battering ram. Each is a model like a building's, with its moving piece
// apart (`spin`, as a windmill has its sails): the catapult's throwing arm, the ram's swinging beam.
import { Geo } from '../geo.js';
import { ST, OAK } from '../kit.js';

const stub = (seed, w, h, d) => () => {
  const g = new Geo(seed);
  g.stage(ST.walls).mat('wood', OAK).box(0, 0.1, 0, w, h, d);
  const a = new Geo(seed + 1);
  a.mat('wood', OAK).box(0, 0, 0, 0.06, 0.06, d);
  return { parts: g.build({ grime: 0.1 }), height: h + 0.1, spin: [{ parts: a.build(), at: [0, h + 0.15, 0], axis: 'x', speed: 0 }] };
};
export const catapult = stub(351, 0.5, 0.3, 0.9);
export const ram = stub(353, 0.5, 0.4, 1.1);
