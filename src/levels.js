// The levels of the game from the third on, each in a file of its own: the lie of its land, what stands on it at
// the start, and what happens as it is played. (campaign.js has their names and goals; world.js makes the world from these.)
//
// A level is: { centre: { x, z, r } where the settlement stands, inland (no sea round it), biome,
//   height(w, x, z), forest(w, x, z, f), rocky / dry / snow (w, x, z, h) -> 0..1, scatter(w, x, z, rng),
//   setup(w, opts), tick(w, dt) }
import level3 from './levels/level3.js';
import level4 from './levels/level4.js';
import level5 from './levels/level5.js';
import level6 from './levels/level6.js';
import level7 from './levels/level7.js';
import level8 from './levels/level8.js';
import level9 from './levels/level9.js';
import level10 from './levels/level10.js';
import level11 from './levels/level11.js';
import level12 from './levels/level12.js';
import level13 from './levels/level13.js';
import level14 from './levels/level14.js';
import level15 from './levels/level15.js';
import level16 from './levels/level16.js';

import siege from './levels/siege.js';

import { after } from './levels/tools.js';

export const SCENARIOS = { level3, level4, level5, level6, level7, level8, level9, level10, level11, level12, level13, level14, level15, level16 };
// (whatever a level does of its own as it is played, these are seen to in all of them: camps that fall, things found)
for (const def of Object.values(SCENARIOS)) { const own = def.tick; def.tick = (w, dt) => { own?.(w, dt); after(w); }; }
// How many times these maps have been redrawn: a game saved on an earlier drawing is not picked up again (save.js),
// since its ground would no longer be the ground the level paints and plays on.
for (const def of Object.values(SCENARIOS)) def.rev = 2;
// The sandbox that is not a level of the game: a place to try things in (?demo=siege). (The finished castle to look
// round stands with the demo village, ?demo=town: world.js, setupStart.)
export const DEMOS = { siege };
for (const def of Object.values(DEMOS)) { const own = def.tick; def.tick = (w, dt) => { own?.(w, dt); after(w); }; }
