// The kinds of ship there are: what they are built of, how they sail, what they carry and what they fight with. How a
// ship goes about her orders is in ships.js. (On its own, with nothing to import but arithmetic, so that the army, the
// dragons and the shipyards can all read it whichever of them is loaded first.)
import { clamp } from './noise.js';

// What each is built of and how long the shipwright is about it (seconds).
export const SHIPS = {
  cog: { name: 'Cog', cost: { plank: 10 }, time: 55 },
  cutter: { name: 'Cutter', cost: { plank: 8, iron: 2 }, time: 60 },
  galleon: { name: 'Galleon', cost: { plank: 22, iron: 8 }, time: 130 },
};
// How they sail and fight. len, beam: of the hull, in tiles.  clear: the room she wants between her and the land.
// turn: how fast she comes round with way on her (radians a second).  room: places for soldiers (a rider takes two,
// an engine four).  hold: how many goods she stows.
// guns: n on each side, `gap` seconds between one and the next, `period` to load them all again; `arc`: how far off
// square to her side they bear; dmg: harm to a ship; wreck: harm to a building; err: how wide they shoot at full range.
export const HULLS = {
  cog: { name: 'Cog', naval: true, hp: 34, att: 0, def: 3, proof: 0.3, speed: 1.65, turn: 0.72, len: 4.2, beam: 1.5, clear: 1.2, room: 16, hold: 12 },
  cutter: {
    name: 'Cutter', naval: true, hp: 28, att: 0, def: 3, proof: 0.3, speed: 2.5, turn: 1.15, len: 3.4, beam: 1.05, clear: 1.2,
    guns: { n: 2, range: 8, period: 4.6, gap: 0.24, arc: 0.85, dmg: 2, wreck: 5, speed: 14, err: 0.5, h: 0.42 },
  },
  galleon: {
    name: 'Galleon', naval: true, hp: 72, att: 0, def: 3, proof: 0.3, speed: 1.35, turn: 0.5, len: 6, beam: 1.8, clear: 2,
    guns: { n: 5, range: 10, period: 8, gap: 0.17, arc: 0.72, dmg: 3, wreck: 10, speed: 14, err: 0.62, h: 0.66 },
  },
};
// The guns of a shore battery. They are laid on ships alone: a landing party has to be met some other way.
export const BATTERY = { n: 2, range: 11, period: 5.5, gap: 0.5, dmg: 3, wreck: 8, speed: 14, err: 0.55, h: 1.15 };
export const WRECK = 9; // seconds a ship is going down before she is out of sight

export const isShip = (kind) => !!HULLS[kind];

// How far a point is from a ship's side (less than nothing: it is aboard her).
export function offHull(u, x, z) {
  const st = HULLS[u.kind], sn = Math.sin(u.dir), cs = Math.cos(u.dir), dx = x - u.x, dz = z - u.z;
  const along = clamp(dx * sn + dz * cs, -st.len * 0.36, st.len * 0.36);
  return Math.hypot(dx - sn * along, dz - cs * along) - st.beam / 2;
}
