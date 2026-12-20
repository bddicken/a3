// VI · The Winter Pass. No village and nothing to build: one company of soldiers at the foot of a pass deep in
// snow, and the enemy dug in at three places along it. Nobody is recruited here, so every man lost stays lost
// (though the wounded mend if they are let stand easy a while, and a few more come up as the first positions fall).
// The valley winds, and there is a goat track over the shoulder that comes out behind the second position.
import { N } from '../world.js';
import { fbm, lerp, smoothstep, path, rag, within, tree, begin, war, camp, army, fog, find, landmark } from './tools.js';

const START = { x: 9.5, z: 54.5, r: 5 };
const VALLEY = [[-4, 55], [10, 55], [24, 53], [38, 50], [47, 45], [50, 34], [46, 25], [34, 19], [22, 13], [10, 9]];
const TRACK = [[30, 51], [27, 42], [31, 33], [40, 27]]; // the goat track: narrow, but it turns the narrows
const POSTS = [{ x: 37.5, z: 50.5 }, { x: 49.5, z: 33.5 }, { x: 21.5, z: 12.5 }];
const PICKETS = [{ x: 23.5, z: 53.5 }, { x: 28.5, z: 39.5 }]; // a watch on the road below the outpost, and another on the goat track
const CLEAR = [[START.x, START.z, 6], ...POSTS.map((p) => [p.x, p.z, 7]), ...PICKETS.map((p) => [p.x, p.z, 4]), [30.5, 35.5, 2.5]];
// how far up the valley's side a spot is: nothing on the floor, one where the crags begin
const side = (w, x, z) => {
  const wide = 4.6 + w.blob(x, z, START.x, START.z, 9) * 3 + POSTS.reduce((n, p) => n + w.blob(x, z, p.x, p.z, 9) * 2.6, 0);
  const d = Math.min(path(x, z, VALLEY) - wide, path(x, z, TRACK) - 1.5) + rag(w, x, z, 0.22) * 2.4;
  return smoothstep(0, 5.5, d);
};

export default {
  centre: START, inland: true,
  height(w, x, z) {
    const s = side(w, x, z);
    const floor = 1.0 + (fbm(w.nH, x * 0.06 + 11, z * 0.06 + 73, 3) - 0.5) * 1.1 + smoothstep(60, 8, z) * 1.3; // the pass climbs to the north
    const crest = 1 - Math.abs(2 * fbm(w.nR, x * 0.19 + 41, z * 0.19 + 17, 3) - 1);
    return floor + s * (4.2 + crest * 2.6 + (fbm(w.nR, x * 0.47 + 9, z * 0.47 + 3, 2) - 0.5) * 1.6);
  },
  rocky: (w, x, z) => smoothstep(0.22, 0.52, side(w, x, z)),
  snow: (w, x, z) => 0.8 - side(w, x, z) * 0.42 + rag(w, x, z, 0.16) * 0.5, // deep on the valley floor; the crags above stand half clear of it
  dry: () => 0.85, // (and what shows through it is frozen earth, not turf)
  // Sunlit snow is bright enough to glow, and here it is the whole ground. Close in, the glow of so large a white
  // field is taken back out again (lighting.js: the widest layer); from far out, a white patch in the dark of the
  // fog of war, it was not, and lay over the snow, the soldiers and the dark round them like a mist. So in this
  // level the glow begins above the brightness of sunlit snow (measured: about 1.6 where the glow elsewhere begins
  // at 0.72): fires and glints still have theirs.
  look: { bloomThreshold: 1.9 },
  earth: ['#5d564f', '#6f6a62'],
  forest: (w, x, z, f) => f + 0.06 - side(w, x, z) * 0.5,
  scatter(w, x, z, rng) {
    if (within(CLEAR, x, z)) return;
    const s = side(w, x, z), rk = fbm(w.nR, x * 0.17, z * 0.17, 2);
    if (s > 0.12 && rk > 0.5 && rng() < 0.5) w.addRock(x, z);
    else if (path(x, z, VALLEY) > 2.2 && ((w.forestAt(x, z) > 0.55 && rng() < 0.42) || rng() < 0.015)) tree(w, x, z, rng, true);
  },
  setup(w, opts = {}) {
    begin(w, { stock: {}, build: [], goods: [] });
    w.rules = { army: true };
    war(w, opts);
    camp(w, { x: POSTS[0].x, z: POSTS[0].z, face: -1.45, name: 'The outpost', leash: 8.5, tents: 3, stakes: 1, kind: 'militia' }, opts.posts?.[0] || POSTED[0]);
    camp(w, { x: POSTS[1].x, z: POSTS[1].z, face: 0.15, name: 'The narrows', leash: 9, tents: 4, stakes: 2, kind: 'spearman' }, opts.posts?.[1] || POSTED[1]);
    camp(w, { x: POSTS[2].x, z: POSTS[2].z, face: 1.05, name: 'The head of the pass', leash: 10, tents: 6, stakes: 2, kind: 'swordsman' }, opts.posts?.[2] || POSTED[2]);
    camp(w, { x: PICKETS[0].x, z: PICKETS[0].z, face: -1.5, name: 'The road watch', leash: 7, tents: 1, stakes: 0, kind: 'militia' }, opts.posts?.[3] || POSTED[3]);
    camp(w, { x: PICKETS[1].x, z: PICKETS[1].z, face: 0.2, name: 'The track watch', leash: 7, tents: 1, stakes: 0, kind: 'axeman' }, opts.posts?.[4] || POSTED[4]);
    army(w, opts.army || COMPANY);
    landmark(w, 'ruin', 40, 22, 2.1);
    find(w, { x: 30.5, z: 35.5, kind: 'fire', mend: true, say: "A herdsman's fire on the goat track: the company warms itself, and every wound is dressed" });
    fog(w, opts);
  },
  // as the first two positions fall, more men come up the pass behind the company
  tick(w) {
    const B = w.battle, sc = (w.script ||= {});
    if (!sc.freed && !B.campLeft(B.camps[0])) {
      sc.freed = true;
      army(w, [['militia', 8, 4, POSTS[0].x + 1.5, POSTS[0].z - 2.5, 0]]);
      w.note('Prisoners freed at the outpost take up arms: eight militia join you', POSTS[0].x, POSTS[0].z, 'good');
    }
    if (!sc.relief && !B.campLeft(B.camps[1])) {
      sc.relief = true;
      army(w, [['swordsman', 6, 3, START.x - 2, START.z, Math.PI / 2], ['crossbowman', 6, 3, START.x - 2, START.z + 2.5, Math.PI / 2]]);
      w.note('A relief column has reached the foot of the pass: swordsmen and crossbowmen', START.x, START.z, 'good');
    }
  },
};
// The company the player marches in with: [kind, men, files, x, z, facing]. And who holds each position:
// [kind, men, files, place across the camp, place in front of the fire]. (Set with tools/level-sim.mjs so that the company
// marched straight through from one position to the next is lost two times in three, and wins every other time if it is
// only let stand easy until its wounds have mended before each one. The goat track and a little thought do the rest.)
export const COMPANY = [
  ['axeman', 10, 5, 12, 53.2, Math.PI / 2], ['swordsman', 8, 4, 12, 56.4, Math.PI / 2], ['pikeman', 8, 4, 8.6, 56.4, Math.PI / 2],
  ['bowman', 8, 4, 8.6, 53.2, Math.PI / 2], ['crossbowman', 6, 3, 5.4, 53.2, Math.PI / 2], ['scout', 5, 5, 5.4, 57, Math.PI / 2],
];
export const POSTED = [
  [['militia', 8, 4, -3, 2.8], ['axeman', 6, 3, 3, 2.8], ['bowman', 6, 6, 0, 1.0]],
  [['spearman', 8, 4, -3.4, 2.8], ['axeman', 8, 4, 3.4, 2.8], ['bowman', 8, 8, 0, 1.0], ['scout', 4, 4, 0, -5.5]],
  [['swordsman', 8, 4, 0, 3.4], ['pikeman', 5, 5, -4.8, 2.6], ['axeman', 6, 3, 4.8, 2.6], ['crossbowman', 7, 7, 0, 1.0], ['knight', 4, 4, -2.6, 5.4]],
  [['militia', 5, 5, 0, 2.2], ['bowman', 3, 3, 0, 0.8]],
  [['axeman', 6, 3, 0, 2.2], ['bowman', 4, 4, 0, 0.8]],
];
