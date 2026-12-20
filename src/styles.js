// Look presets: lighting, atmosphere and season. Everything that defines
// "the look" lives here so art direction can change without touching game code.

const cloth = {
  // one strong, period-plausible dye colour per trade, so a job reads at a glance
  carrier: { tunic: '#cc9c30', hose: '#6a4a30', hood: '#a84430' }, // weld yellow, russet hood
  builder: { tunic: '#4570b4', hose: '#cfc4a8' }, // woad blue, pale hose
  woodcutter: { tunic: '#4a8a3c', hose: '#5c4028', hat: '#bc3a2e' }, // green, red cap
  mason: { tunic: '#c6bea8', hose: '#4c5e84', apron: '#6e4628' }, // undyed white, leather apron
  farmer: { tunic: '#cc6a34', hose: '#6a5a34' }, // madder orange under a straw hat
  sawyer: { tunic: '#3a908a', hose: '#4c3a2e', apron: '#74502e' }, // teal
  guard: { tunic: '#4c505a', hose: '#3a3634', tabard: '#bc2e24', sleeve: '#a4aab2' }, // red tabard over mail
  miller: { tunic: '#d8ceb4', hose: '#8a7a5c', apron: '#b8a882', hat: '#e0d8c4' }, // flour-white
  baker: { tunic: '#e2b46a', hose: '#7a5a3a', apron: '#d6cdb6' }, // warm cream, white apron
  swineherd: { tunic: '#8a9a44', hose: '#5a4630' }, // moss green
  butcher: { tunic: '#b84438', hose: '#3a3634', apron: '#cfc3aa', hat: '#3a3634' }, // red, pale apron
  vintner: { tunic: '#7a3a8a', hose: '#4a4038', kerchief: '#e8c044' }, // grape purple
  fisher: { tunic: '#3a7ab8', hose: '#c8b890', hat: '#2a4a78' }, // sea blue
  miner: { tunic: '#6a5a48', hose: '#3a3430', jerkin: '#4a3a2c', hat: '#5a4630' }, // earth brown, leather cap
  smelter: { tunic: '#b8642a', hose: '#3a3430', apron: '#4a3424', hat: '#4a3424' }, // furnace orange
  smith: { tunic: '#5a6a7a', hose: '#3a3430', apron: '#3a2a20', hat: '#b8382c' }, // steel grey, red bandana
  carpenter: { tunic: '#b89a4a', hose: '#5a4a34', apron: '#8a6a44', hat: '#6a8a3a' }, // sawdust gold
  tanner: { tunic: '#9a5a3a', hose: '#5a4a34', apron: '#5a3a22', hat: '#d8c8a0' }, // tan-bark red-brown
  groom: { tunic: '#5a8a6a', hose: '#6a5238', kerchief: '#e8c044', hat: '#6a4a30' }, // sage green
  innkeeper: { tunic: '#c84a5a', hose: '#4a3a30', apron: '#d6cdb6' }, // cheerful rose
  militia: { tunic: '#8a6a3a', hose: '#4a4038', hat: '#6a4a30' }, // homespun
  scout: { tunic: '#3f7a4a', hose: '#4a3a30', tabard: '#e0c040', hat: '#5a3c22' }, // green rider, yellow blanket and shield
  knight: { tunic: '#4c505a', hose: '#3a3634', tabard: '#c8322c', sleeve: '#a4aab2' }, // red trapper and tabard over mail
  axeman: { tunic: '#b8502c', hose: '#4a3a30', tabard: '#d8a02c', hat: '#5a3c22' }, // rust, yellow shield
  spearman: { tunic: '#3a7a5a', hose: '#4a3a30', tabard: '#3a7a5a' }, // green
  bowman: { tunic: '#4a7a34', hose: '#5a4a30', hood: '#3a6a2c' }, // forest green
  swordsman: { tunic: '#4c505a', hose: '#3a3634', tabard: '#2f62b8', sleeve: '#a4aab2' }, // blue tabard over mail
  pikeman: { tunic: '#4c505a', hose: '#3a3634', tabard: '#e0b83a', sleeve: '#a4aab2' }, // gold tabard
  crossbowman: { tunic: '#6a3a6a', hose: '#3a3634', tabard: '#6a3a6a', sleeve: '#a4aab2' }, // plum
};

const base = {
  // ground (these are final surface colours; fine detail is added by textures)
  grassA: '#54722c', grassB: '#668434', grassDark: '#445e28',
  forestA: '#3f4a26', forestB: '#4a4230',
  sand: '#d4be8c', sandWet: '#9a8862', lakebed: '#3a5a50',
  dirt: '#7c6240', road: '#8e8370', roadEdge: '#6c5438', soil: '#4a3828', stubble: '#8a7a4c',
  water: '#1c5a70', shallow: '#58c8c0', shoal: '#a8e8d4', // open water; clear shallows; the thinnest water over pale sand
  foam: '#ffffff', foamAmt: 1, wetTint: '#cbbfae', caustics: 1, // surf and how solid it is (0-1); what wetting does to sand (a multiplier); light netted on the shallows (0-1)
  // foliage
  leaves: ['#2e5218', '#426a1e', '#5a8228', '#76983a'],
  needles: ['#22381c', '#2f4c26', '#3d5e30', '#4a6c3a'],
  grass: ['#4a682a', '#5a7a30', '#6c8c3a', '#849c48'],
  grassDry: '#9a9458',
  wheatYoung: '#78983a', wheatRipe: '#e2b848',
  // used by the HUD icons
  trunk: '#5c4a3a', wood: '#9a8060', woodDark: '#5a4634', woodLight: '#c9b48c',
  stone: '#9a968c', stoneDark: '#6a665e', plaster: '#e8dfc8', metal: '#8a8d92',
  roofTile: '#a8583c', roofThatch: '#b8a878', roofSlate: '#7d8288', roofGreen: '#8a7a64',
  cloth,
};

// Lighting keys shared by every look (see lighting.js):
//   sun / hemi / env    the key light, the sky's fill (cool) and the ground's bounce (warm), and reflections
//   skyGain, skySat     how bright and how blue the sky itself is drawn
//   bloom…              the glow: strength, where it starts (threshold), how gradually (knee), its ceiling (cap), spread (radius)
//   glow, rays          light in the air on the sun's side of the frame, and how streaked into shafts it is
//   haze, hazeColor     distance warms toward the sun's side of the horizon
//   rim, rimColor       the edge light on figures and roofs
//   cloudShadow/Cover   how deep the drifting cloud shadows are and how much of the land they cover
//   shade, warm         the grade: what shadows and lights are multiplied by (r, g, b)
//   gamma               below 1 lifts the middle tones;  aoColor: the colour of contact shadows
//   glint               glitter on the water;  smoke: the colour of chimney smoke
export const STYLES = {
  summer: {
    label: 'Clear Summer Day',
    blurb: 'High sun, blue sky, crisp shadows',
    sky: '#9fc4e8', fog: '#b4cdf0', fogDensity: 0.0038,
    sunColor: '#fff0d2', sunIntensity: 5.8,
    hemiSky: '#a8c2ff', hemiGround: '#b49c5c', hemiIntensity: 0.7,
    turbidity: 2.2, rayleigh: 1.0, mie: 0.004, clouds: 0.3, cloudDensity: 0.42,
    envIntensity: 0.5, exposure: 0.86, time: 0.6,
    bloom: 0.6, bloomThreshold: 0.7, bloomKnee: 1.3, bloomCap: 1.3, bloomRadius: 0.8,
    glow: 0.3, rays: 0.5, haze: 0.6, hazeColor: '#e4e6e0',
    rim: 0.6, rimColor: '#fff0dc', cloudShadow: 0.26, cloudCover: 0.4,
    saturation: 0.34, contrast: 1.06, gamma: 0.93, shade: [0.93, 0.97, 1.1], warm: [1.04, 1.0, 0.94],
    aoColor: '#1c1a3a', vignette: 0.14,
    pal: base,
  },

  golden: {
    label: 'Golden Hour',
    blurb: 'Low warm sun, long shadows, hazy air',
    sky: '#e8c89a', fog: '#e6c8a4', fogDensity: 0.0052,
    sunColor: '#ffcf94', sunIntensity: 5.4,
    hemiSky: '#b0b8f6', hemiGround: '#c08a50', hemiIntensity: 0.68,
    turbidity: 5, rayleigh: 1.6, mie: 0.008, clouds: 0.42, cloudDensity: 0.4,
    envIntensity: 0.5, exposure: 0.92, time: 0.13,
    skyGain: 0.27, skyMax: 1.0, skySat: 1.4,
    bloom: 0.6, bloomThreshold: 0.74, bloomKnee: 1.2, bloomCap: 1.1, bloomRadius: 0.85,
    glow: 0.4, glowColor: '#ffc07a', rays: 0.7, haze: 0.8, hazeColor: '#ffd09a',
    rim: 0.9, rimColor: '#ffd9a0', cloudShadow: 0.2, cloudCover: 0.4,
    saturation: 0.36, contrast: 1.07, gamma: 0.93, shade: [0.95, 0.95, 1.1], warm: [1.07, 1.0, 0.9],
    aoColor: '#241a40', vignette: 0.18,
    smoke: '#f4dcb8', glint: 1.2,
    windowGlow: 0.75, // the first candles are lit indoors
    pal: base,
  },

  autumn: {
    label: 'Autumn',
    blurb: 'Turning leaves, dry grass and a lower sun',
    sky: '#b8cbe0', fog: '#c4d0e4', fogDensity: 0.0046,
    sunColor: '#ffe2b4', sunIntensity: 5.9,
    hemiSky: '#a6bcff', hemiGround: '#b88c50', hemiIntensity: 0.66,
    turbidity: 3.5, rayleigh: 1.2, mie: 0.006, clouds: 0.5, cloudDensity: 0.45,
    envIntensity: 0.5, exposure: 0.88, time: 0.3,
    bloom: 0.62, bloomThreshold: 0.68, bloomKnee: 1.3, bloomCap: 1.3, bloomRadius: 0.8,
    glow: 0.32, glowColor: '#ffd49a', rays: 0.6, haze: 0.7, hazeColor: '#f4dcb4',
    rim: 0.7, rimColor: '#ffe6c0', cloudShadow: 0.3, cloudCover: 0.46,
    saturation: 0.36, contrast: 1.07, gamma: 0.93, shade: [0.93, 0.96, 1.12], warm: [1.05, 1.0, 0.92],
    aoColor: '#201a3c', vignette: 0.15,
    pal: {
      ...base,
      grassA: '#6e7032', grassB: '#84803c', grassDark: '#58582a',
      forestA: '#5a4826', forestB: '#6a4a28',
      leaves: ['#6e3416', '#a85a1c', '#c48a28', '#8a6a24', '#5a5a22'],
      grass: ['#5a5a26', '#74702e', '#908238', '#a89448'],
      grassDry: '#b8a05c',
      wheatYoung: '#8a8a3e',
    },
  },
};

STYLES.night = {
  label: 'Moonlit Night',
  blurb: 'A bright moon, stars, lit windows and lanterns',
  night: true,
  sky: '#070f26', skyHorizon: '#24407c', fog: '#1e3464', fogDensity: 0.0052,
  sunColor: '#a4c0ff', sunIntensity: 2.7, // the moon
  hemiSky: '#6a8ce0', hemiGround: '#20284a', hemiIntensity: 0.7,
  turbidity: 2, rayleigh: 1.0, mie: 0.004, clouds: 0.25, cloudDensity: 0.4,
  envIntensity: 0.2, exposure: 0.84, time: 0.62,
  bloom: 0.9, bloomThreshold: 0.55, bloomKnee: 0.9, bloomCap: 2.2, bloomRadius: 0.85,
  glow: 0.25, glowColor: '#9cb8ff', rays: 0.3, haze: 0.5, hazeColor: '#3a5a9c',
  rim: 1.1, rimColor: '#b8d0ff', rimOpen: 0.6, cloudShadow: 0,
  saturation: 0.3, contrast: 1.05, gamma: 0.95, shade: [0.86, 0.94, 1.2], warm: [1.0, 1.0, 1.0],
  aoColor: '#060a20', vignette: 0.22,
  windowGlow: 3.4, groundGlow: 1.3, // lit panes, and the light they throw on the ground
  smoke: '#8490b4', glint: 1.6,
  pal: { ...base, water: '#16345c', shallow: '#3c88a8', shoal: '#5a9cb0', foam: '#93a2bc', foamAmt: 0.42, caustics: 0.3 },
};

export const STYLE_ORDER = ['golden', 'summer', 'autumn', 'night'];
