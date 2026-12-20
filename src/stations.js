// Work stations: the bench, block or anvil a trade sets up outside its door, so
// you can watch the work being done. Built in metres like the people; the
// worker stands about half a metre away on the +z side, facing -z.
import { Geo, V } from './geo.js';

const HP = Math.PI / 2;
const WOOD = '#b08a5c', DARK = '#5e6166';

const BUILD = {
  // a smith's anvil on an oak stump, a billet glowing on its face
  anvil(g) {
    g.mat('bark', '#7a6248').cyl(0, 0, 0, 0.2, 0.23, 0.44, { seg: 10 });
    g.mat('wood', '#c9a878').cyl(0, 0.44, 0, 0.2, 0.2, 0.012, { seg: 10 });
    g.mat('iron', DARK).box(0, 0.45, 0, 0.2, 0.06, 0.16);
    g.box(0, 0.51, 0, 0.1, 0.07, 0.1);
    g.box(0, 0.58, 0, 0.34, 0.075, 0.15);
    g.rod(V(0.17, 0.62, 0), V(0.36, 0.635, 0), 0.05, 0.012, { seg: 7 }); // the horn
    g.mat('glow', '#ffffff').box(-0.03, 0.655, 0.01, 0.16, 0.022, 0.04);
    g.mat('wood', '#6a4a30').cyl(-0.34, 0, 0.1, 0.12, 0.13, 0.26, { seg: 9 }); // slack tub
    g.mat('iron', '#3a3c40').torus(-0.34, 0.2, 0.1, 0.128, 0.008, { rx: HP, seg: 10 });
  },
  // a sawhorse with a board clamped across it
  sawhorse(g) {
    for (const x of [-0.32, 0.32]) {
      g.mat('wood', WOOD).beam(V(x, 0, -0.2), V(x, 0.58, 0), 0.05, 0.05);
      g.beam(V(x, 0, 0.2), V(x, 0.58, 0), 0.05, 0.05);
    }
    g.mat('wood', '#9a7650').box(0, 0.55, 0, 0.8, 0.07, 0.09);
    g.mat('planks', '#d8b680').box(0.08, 0.62, 0.02, 1.0, 0.04, 0.2, { ry: 0.12 });
    g.mat('planks', '#c8a670').box(-0.1, 0, -0.34, 0.8, 0.035, 0.16, { ry: -0.3 }); // offcuts
    g.mat('fabric', '#e4cc98').sphere(0.1, 0.0, 0.28, 0.16, { sy: 0.12 }); // sawdust
  },
  // the butcher's block, with a side of meat on it
  block(g) {
    g.mat('bark', '#7a6248').cyl(0, 0, 0, 0.25, 0.27, 0.56, { seg: 11 });
    g.mat('wood', '#d8b88a').cyl(0, 0.56, 0, 0.245, 0.245, 0.02, { seg: 11 });
    g.mat('leather', '#b8453a').sphere(0.02, 0.62, 0, 0.11, { sx: 1.5, sy: 0.5, sz: 0.9 });
    g.mat('fabric', '#f0e4d2').sphere(0.14, 0.63, 0.0, 0.035);
    g.mat('wood', '#8a6a48').cyl(0.42, 0, -0.05, 0.13, 0.14, 0.24, { seg: 9 }); // pail
  },
  // sacks of grain and flour, one open
  sacks(g) {
    g.mat('fabric', '#cdbd98').sphere(-0.16, 0.2, -0.05, 0.2, { sy: 1.15 });
    g.sphere(0.2, 0.17, -0.1, 0.19, { sy: 1.0, sx: 1.1 });
    g.mat('fabric', '#bfae88').sphere(0.02, 0.3, 0.05, 0.19, { sy: 1.6, sx: 0.95 });
    g.mat('rope', '#8a7248').torus(0.02, 0.56, 0.05, 0.1, 0.014, { rx: HP, seg: 9 });
    g.mat('fabric', '#f6f0e2').sphere(0.02, 0.57, 0.05, 0.1, { sy: 0.5 }); // flour
    g.mat('fabric', '#f0e8d6').sphere(0.05, 0.005, 0.32, 0.2, { sy: 0.06 }); // a dusting on the ground
  },
  // a trestle table of loaves fresh from the oven
  table(g) {
    for (const x of [-0.38, 0.38]) { g.mat('wood', WOOD).beam(V(x, 0, -0.16), V(x, 0.6, 0), 0.045, 0.045); g.beam(V(x, 0, 0.16), V(x, 0.6, 0), 0.045, 0.045); }
    g.mat('planks', '#c9a878').box(0, 0.6, 0, 1.0, 0.04, 0.46);
    g.mat('fabric', '#f0e8d6').box(0, 0.642, 0, 0.6, 0.006, 0.4);
    for (let i = 0; i < 5; i++) g.mat('leather', i % 2 ? '#c98a3c' : '#b87a30').sphere(-0.3 + i * 0.15, 0.69, (i % 2 ? 0.07 : -0.07), 0.075, { sy: 0.66, sx: 1.2 });
    g.mat('thatch', '#b89a5c').cyl(0.6, 0, 0.1, 0.16, 0.19, 0.2, { seg: 10 }); // basket
  },
  // a hide laced into a drying frame
  frame(g) {
    for (const x of [-0.4, 0.4]) g.mat('wood', WOOD).rod(V(x, 0, 0.1), V(x, 1.05, -0.18), 0.03, 0.026, { seg: 6 });
    for (const y of [0.15, 0.98]) g.rod(V(-0.44, y, 0.06 - y * 0.26), V(0.44, y, 0.06 - y * 0.26), 0.025, 0.025, { seg: 6 });
    g.rod(V(0, 0, -0.5), V(0, 0.9, -0.16), 0.028, 0.025, { seg: 6 }); // prop
    g.mat('leather', '#c8a070').box(0, 0.22, -0.02, 0.6, 0.7, 0.014, { rx: -0.255 });
    g.mat('leather', '#a87e50').box(0.05, 0.4, -0.055, 0.34, 0.36, 0.014, { rx: -0.255 });
  },
  // a casting bed: moulds in a stone trough, one of them still bright
  crucible(g) {
    g.mat('rock', '#bdb6aa').box(0, 0, 0, 0.7, 0.34, 0.4);
    g.mat('iron', '#3a3c40').box(0, 0.34, 0, 0.6, 0.03, 0.3);
    for (let i = 0; i < 3; i++) g.mat(i === 1 ? 'glow' : 'iron', i === 1 ? '#ffffff' : '#8a8d92').box(-0.19 + i * 0.19, 0.365, 0, 0.13, 0.03, 0.22);
    g.mat('wood', '#6a4a30').cyl(0.52, 0, 0.05, 0.13, 0.14, 0.3, { seg: 9 });
  },
  // a heap of what came up out of the mine, to be broken small
  heap(g, o) {
    const cols = HEAPS[o.tint] || ['#5a4a40', '#6e5a4a', '#4a3e36'];
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, r = i < 5 ? 0.22 : 0.08, y = i < 5 ? 0.09 : 0.26;
      g.mat('rock', cols[i % cols.length]).sphere(Math.cos(a) * r, y + (i === 8 ? 0.12 : 0), Math.sin(a) * r * 0.8, 0.13 + (i % 3) * 0.03, { sy: 0.75 });
    }
    g.mat('thatch', '#b89a5c').cyl(0.5, 0, 0.05, 0.17, 0.2, 0.24, { seg: 10 }); // basket
  },
};

const HEAPS = { coal: ['#2a2622', '#35302c', '#1e1c1a'], iron: ['#7a4e3a', '#8a5a40', '#5e4a40'], gold: ['#8a7a5a', '#c8a840', '#6e6250'] };
export const STATION_KINDS = Object.keys(BUILD);

export function stationModel(kind, o = {}) {
  const g = new Geo(700 + STATION_KINDS.indexOf(kind) * 7 + (o.tint ? o.tint.length : 0), { jitter: 0.04, uvMul: 1 / 3.5 });
  BUILD[kind](g, o);
  return { parts: g.build({ grime: 0.25 }), height: 1 };
}
