// The asset register: every model in the game, with a stable ID so it can be
// referred to by name ("B-03 needs a taller roof"). The asset library page
// (assets.html) lists these; the game builds its world from the same functions.

import * as THREE from 'three';
import { Geo, toObject } from './geo.js';
import { makeTerrainMaterial, makeWaterMaterial } from './materials.js';
import { treeModel, rockModel, stoneModel, grassGeometry, cropGeometry, shrubModel } from './nature.js';
import { buildingModel, scaffoldModel, propModel, engineModel } from './buildings.js';
import { VILLAGER_KINDS, makeVillager, animateVillager, goodsObject } from './people.js';
import { mulberry32 } from './noise.js';
import { stationModel } from './stations.js';
import { dragonMesh } from './dragon/mesh.js';
import { campModel } from './camp.js';
import { shipOnShow } from './fleet/show.js';
import { HULLS } from './hulls.js';

// The bench that goes with each workshop pose, and how far back from it the worker stands (metres).
const BENCH = { forge: ['anvil', 0.56], saw: ['sawhorse', 0.5], cleave: ['block', 0.52], knead: ['table', 0.5], scrape: ['frame', 0.46], stoke: ['crucible', 0.56], scoop: ['sacks', 0.5] };

export const GROUPS = [
  ['B', 'Buildings'], ['V', 'Villagers'], ['D', 'Dragons'], ['S', 'Ships'], ['T', 'Trees'], ['R', 'Rocks'], ['G', 'Ground cover & crops'],
  ['P', 'Props'], ['C', 'Carried goods'], ['E', 'Terrain & roads'], ['M', 'Surface materials'],
];

const obj = (model, c) => {
  const object = toObject(model.parts, c.mats);
  if (!model.spin) return { object };
  const spins = model.spin.map((sp) => {
    const o = toObject(sp.parts, c.mats);
    o.position.set(...sp.at);
    object.add(o);
    return { o, axis: sp.axis || 'z', speed: sp.speed ?? 0.7 };
  });
  return { object, animate(dt) { for (const sp of spins) sp.o.rotation[sp.axis] += sp.speed * dt; } };
};

function villager(kind, name, note) {
  return {
    name, note, anims: ['idle', 'walk', 'run', 'work', 'pave', 'dig', 'sow', 'plant', 'pick', 'serve', 'pickup', 'putdown', 'bind', 'fish', 'fight', 'charge', 'die', 'cheer', 'forge', 'saw', 'cleave', 'knead', 'scrape', 'stoke', 'scoop'],
    build(c) {
      const v = makeVillager(kind, VILLAGER_KINDS.indexOf(kind), c.mats, c.pal);
      const object = new THREE.Group(), benches = {};
      object.add(v.group);
      return {
        object,
        villager: v, // (for looking at a pose from the console)
        animate(dt, st) {
          // the workshop poses bring their bench with them
          for (const k in benches) benches[k].visible = k === st.anim;
          if (BENCH[st.anim] && !benches[st.anim]) {
            const [bk, off] = BENCH[st.anim], o = (benches[st.anim] = toObject(stationModel(bk).parts, c.mats));
            o.scale.setScalar(1 / 3.5); o.position.z = off / 3.5; o.rotation.y = Math.PI;
            object.add(o);
          }
          if (st.anim === 'pickup' && v.actT > 1.9) v.actT = 0; // loop the lift
          if (st.anim === 'die' && v.actT > 3.2) v.actT = 0; // get up and fall again
          animateVillager(v, st.anim, st.anim === 'pickup' && v.actT < 0.5 && v.lastAnim === 'pickup' ? null : st.carry, dt, st.anim === 'run' ? 0.65 : 0.36, c.mats);
        },
      };
    },
  };
}

// A ship out of the water, standing on her keel, with a breeze in her sails.
function ship(kind, note) {
  return {
    name: HULLS[kind].name, note,
    build(c) {
      const { object, sails, colours } = shipOnShow(kind, 0, c.mats);
      object.position.y = -new THREE.Box3().setFromObject(object).min.y;
      let t = 0;
      return { object, animate(dt) {
        t += dt;
        for (const s of sails) s.scale.z = 0.95 + 0.07 * Math.sin(t * 1.7) + 0.04 * Math.sin(t * 4.3);
        for (const f of colours) f.rotation.y = 1.9 + 0.12 * Math.sin(t * 1.3);
      } };
    },
  };
}

function canvasTex(size, paint, srgb) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  paint(cv.getContext('2d'), size);
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// A 6 x 6 tile patch of terrain using the game's ground shader.
function groundPatch(c, paintMacro, paintMask) {
  const T = 6, S = 192;
  const macro = canvasTex(S, (ctx, s) => { ctx.fillStyle = c.pal.grassA; ctx.fillRect(0, 0, s, s); paintMacro && paintMacro(ctx, s / T); }, true);
  const mask = canvasTex(S, (ctx, s) => { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, s, s); paintMask && paintMask(ctx, s / T); }, false);
  const g = new THREE.PlaneGeometry(T, T, 24, 24);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, makeTerrainMaterial(macro, mask, T));
  m.receiveShadow = true;
  m.position.y = 0.012;
  return m;
}

const roadPath = (ctx, px) => {
  ctx.beginPath();
  ctx.moveTo(-px, 3.2 * px);
  ctx.bezierCurveTo(2 * px, 3.4 * px, 3 * px, 2.2 * px, 7 * px, 2.6 * px);
  ctx.moveTo(3.1 * px, 2.7 * px);
  ctx.lineTo(3.4 * px, 7 * px);
};

function scatter(geometry, material, count, radius, seed, scale = [0.8, 1.3]) {
  const im = new THREE.InstancedMesh(geometry, material, count);
  const rnd = mulberry32(seed), d = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * radius;
    d.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    d.rotation.y = rnd() * Math.PI * 2;
    d.scale.setScalar(scale[0] + rnd() * (scale[1] - scale[0]));
    d.updateMatrix();
    im.setMatrixAt(i, d.matrix);
  }
  im.receiveShadow = true;
  return im;
}

function swatch(key, tint) {
  return (c) => {
    const g = new Geo(3, { jitter: 0 });
    g.mat(key, tint || '#ffffff');
    g.box(-0.55, 0, 0, 0.8, 0.8, 0.8);
    g.sphere(0.55, 0.42, 0, 0.42, { seg: 32, rings: 20 });
    return { object: toObject(g.build(), c.mats) };
  };
}

function cropPatch(stage) {
  return (c) => {
    const group = new THREE.Group();
    group.add(groundPatch(c, (ctx, px) => { ctx.fillStyle = c.pal.soil; ctx.fillRect(1.5 * px, 1.5 * px, 3 * px, 3 * px); },
      (ctx, px) => { ctx.fillStyle = '#00ff00'; ctx.fillRect(1.5 * px, 1.5 * px, 3 * px, 3 * px); }));
    const geo = cropGeometry();
    for (let x = -1; x <= 1; x++)
      for (let z = -1; z <= 1; z++) {
        const m = new THREE.Mesh(geo, c.mats.crops[stage]);
        m.position.set(x, 0.012, z);
        m.scale.y = 0.35 + 0.65 * (stage / 5);
        m.receiveShadow = true;
        group.add(m);
      }
    return { object: group, noGround: true };
  };
}

const LIST = [
  // ---- buildings
  ['B-01', { name: 'Storehouse', note: 'Rubble-stone ground floor with arched great doors, jettied timber upper floor, clay tile roof, hoist', build: (c) => obj(buildingModel('storehouse'), c) }],
  ['B-02', { name: "Woodcutter's Lodge", note: 'Log cabin on a fieldstone footing, mossy shingle roof, porch, stone chimney, woodshed', build: (c) => obj(buildingModel('woodcutter'), c) }],
  ['B-03', { name: 'Sawmill', note: 'Open post-and-beam shed, shingle roof, stone-and-board tool store, saw trestles', build: (c) => obj(buildingModel('sawmill'), c) }],
  ['B-04', { name: 'Quarry Hut', note: 'Block-stone hut under thatch, canvas awning over the banker, shear-legs crane', build: (c) => obj(buildingModel('quarry'), c) }],
  ['B-05', { name: 'Farmstead', note: 'Thatched timber-frame house on a stone plinth, boarded barn with hay loft, yard', build: (c) => obj(buildingModel('farm'), c) }],
  ['B-06', { name: 'Scaffolding', note: 'Shown around buildings under construction (3 x 3 plot here)', build: (c) => obj(scaffoldModel(3, 3, 1.5), c) }],
  ['B-07', { name: 'Windmill', note: 'Stone tower mill with turning sails', build: (c) => obj(buildingModel('mill'), c) }],
  ['B-08', { name: 'Bakery', note: 'Domed bread oven, flour sacks and loaves', build: (c) => obj(buildingModel('bakery'), c) }],
  ['B-09', { name: 'Pig Farm', note: 'Sty, pen and pigs', build: (c) => obj(buildingModel('pigfarm'), c) }],
  ['B-10', { name: "Butcher's", note: 'Shop front with hams and sausages on the rail', build: (c) => obj(buildingModel('butcher'), c) }],
  ['B-11', { name: 'Vineyard', note: 'Press house with rows of vines', build: (c) => obj(buildingModel('vineyard'), c) }],
  ['B-12', { name: "Fisher's Hut", note: 'Net racks, drying fish and a boat', build: (c) => obj(buildingModel('fishery'), c) }],
  ['B-13', { name: 'Inn', note: 'Where the villagers eat and drink', build: (c) => obj(buildingModel('inn'), c) }],
  ['B-14', { name: 'Coal Mine', note: 'Timbered adit in a rock mound, coal carts', build: (c) => obj(buildingModel('coalmine'), c) }],
  ['B-15', { name: 'Iron Mine', note: 'Headframe and winch over the shaft', build: (c) => obj(buildingModel('ironmine'), c) }],
  ['B-16', { name: 'Gold Mine', note: 'Adit and washing sluice', build: (c) => obj(buildingModel('goldmine'), c) }],
  ['B-17', { name: 'Iron Smelter', note: 'Furnace, bellows and iron bars', build: (c) => obj(buildingModel('smelter'), c) }],
  ['B-18', { name: 'Mint', note: 'Strong stone house where gold is refined', build: (c) => obj(buildingModel('mint'), c) }],
  ['B-19', { name: 'Tannery', note: 'Tanning vats and stretched hides', build: (c) => obj(buildingModel('tannery'), c) }],
  ['B-20', { name: 'Weapon Workshop', note: 'Carpentry shop for axes, spears and bows', build: (c) => obj(buildingModel('weaponshop'), c) }],
  ['B-21', { name: 'Armour Workshop', note: 'Shields and leather armour', build: (c) => obj(buildingModel('armorshop'), c) }],
  ['B-22', { name: 'Weapon Smithy', note: 'Forge and anvil for swords, pikes and crossbows', build: (c) => obj(buildingModel('weaponsmith'), c) }],
  ['B-23', { name: 'Armour Smithy', note: 'Forge for iron armour and shields', build: (c) => obj(buildingModel('armorsmith'), c) }],
  ['B-24', { name: 'Stables', note: 'Stalls, paddock and hay loft', build: (c) => obj(buildingModel('stables'), c) }],
  ['B-25', { name: 'Siege Workshop', note: 'Open shed with a war engine under way', build: (c) => obj(buildingModel('siegeshop'), c) }],
  ['B-26', { name: 'Schoolhouse', note: 'Where new villagers are trained', build: (c) => obj(buildingModel('school'), c) }],
  ['B-27', { name: 'Barracks', note: 'Fortified hall where soldiers are equipped', build: (c) => obj(buildingModel('barracks'), c) }],
  ['B-28', { name: 'Watchtower', note: 'Stone tower with a fighting top', build: (c) => obj(buildingModel('watchtower'), c) }],
  ['B-29', { name: 'Town Hall', note: 'The seat of the settlement', build: (c) => obj(buildingModel('townhall'), c) }],
  ['B-30', { name: 'Marketplace', note: 'Stalls for trading goods', build: (c) => obj(buildingModel('market'), c) }],
  ['B-31', { name: 'Stone Wall', note: 'A run of the curtain wall, as it joins up tile by tile', build: (c) => obj(buildingModel('wall'), c) }],
  ['B-32', { name: 'Gatehouse', note: 'The gate in the curtain wall', build: (c) => obj(buildingModel('gate'), c) }],
  ['B-33', { name: 'Wall Tower', note: 'A square tower standing on the wall', build: (c) => obj(buildingModel('walltower'), c) }],
  ['B-34', { name: 'Great Tower', note: 'A great round tower for a corner of the wall', build: (c) => obj(buildingModel('bastion'), c) }],
  ['B-35', { name: 'Keep', note: 'The heart of the castle', build: (c) => obj(buildingModel('keep'), c) }],
  ['B-36', { name: 'Palace', note: "The lord's residence", build: (c) => obj(buildingModel('palace'), c) }],
  ['B-37', { name: 'Chapel', note: 'Where the wounded are tended', build: (c) => obj(buildingModel('chapel'), c) }],
  ['B-40', { name: 'Palisade', note: 'A run of the wooden wall: sharpened logs lashed to a rail', build: (c) => obj(buildingModel('palisade'), c) }],
  ['B-38', { name: 'Catapult', note: 'A siege engine: throws stones at walls and towers from beyond the reach of their archers', build: (c) => obj(engineModel('catapult'), c) }],
  ['B-39', { name: 'Battering Ram', note: 'A siege engine: a roofed ram on wheels, for gates', build: (c) => obj(engineModel('ram'), c) }],
  ['B-41', { name: 'Dragon Farm', note: 'A fire-warmed hatching basket, a tack room and a lookout for the groom', build: (c) => obj(buildingModel('dragonfarm'), c) }],
  ['B-42', { name: 'Shipyard', note: 'Boarded hall on a stone footing with a saw floor beside it; the jetty and the slipway are laid out to suit the shore', build: (c) => obj(buildingModel('shipyard'), c) }],
  ['B-43', { name: 'Shore Battery', note: 'Round stone redoubt with a breastwork, and two guns on a bed that turns to follow a ship', build: (c) => obj(buildingModel('battery'), c) }],
  ['B-44', { name: 'Quay', note: 'A stone landing with a crane over the water, and a roof to keep the goods of an island dry', build: (c) => obj(buildingModel('quay'), c) }],
  // ---- dragons
  ['D-01', { name: 'Dragon Rider', note: 'Ocean scales and copper wings under a blue pennon', build: () => dragonMesh() }],
  ['D-02', { name: 'The Red Rider', note: 'The scarred, broken-horned guardian of Ember Keep', build: () => dragonMesh(1) }],
  ['D-03', { name: 'Hatchling', note: 'A young dragon exercising its wings', build: () => dragonMesh(0, 'hatchling') }],
  ['D-04', { name: 'Dragon Egg', note: 'Heat seeps through the crack in a gilded eggshell', build: () => dragonMesh(0, 'egg') }],
  // ---- ships
  ['S-01', ship('cog', 'A round-bellied carrier: sixteen soldiers on her deck, or twelve loads of goods on her hatch')],
  ['S-02', ship('cutter', 'Small, narrow and quick, with two light guns a side')],
  ['S-03', ship('galleon', 'The largest thing afloat: two decks, three masts and five heavy guns a side')],
  // ---- villagers
  ['V-01', villager('carrier', 'Carrier', 'Hooded serf who hauls goods between buildings')],
  ['V-02', villager('builder', 'Builder', 'Straw hat and mallet; lays roads and raises buildings')],
  ['V-03', villager('woodcutter', 'Woodcutter', 'Felling axe and wool cap')],
  ['V-04', villager('mason', 'Stonemason', 'Leather apron, linen coif and pick')],
  ['V-05', villager('farmer', 'Farmer', 'Straw hat and scythe')],
  ['V-06', villager('sawyer', 'Sawyer', 'Leather apron and linen coif; works inside the sawmill')],
  ['V-07', villager('guard', 'Guard', 'Kettle helm, mail, tabard, spear and round shield')],
  ['V-08', villager('miller', 'Miller', 'Flour-white smock and coif, wooden grain scoop')],
  ['V-09', villager('baker', 'Baker', 'Tall white cap and apron, oven peel with a loaf')],
  ['V-10', villager('swineherd', 'Swineherd', 'Moss-green tunic, straw hat and staff')],
  ['V-11', villager('butcher', 'Butcher', 'Red tunic, pale apron and cleaver')],
  ['V-12', villager('vintner', 'Vintner', 'Grape-purple tunic, straw hat, basket of grapes')],
  ['V-13', villager('fisher', 'Fisher', 'Sea-blue tunic and cap, rod over the shoulder')],
  ['V-14', villager('miner', 'Miner', 'Leather cap with a lamp, jerkin and pick')],
  ['V-15', villager('smelter', 'Smelter', 'Furnace-orange tunic, leather apron, tongs with a hot billet')],
  ['V-16', villager('smith', 'Smith', 'Steel-grey tunic, dark apron, red bandana and hammer')],
  ['V-17', villager('carpenter', 'Carpenter', 'Sawdust-gold tunic, apron and bow saw')],
  ['V-18', villager('tanner', 'Tanner', 'Red-brown tunic, hide apron and scraper')],
  ['V-19', villager('groom', 'Groom', 'Sage tunic, yellow kerchief and pitchfork')],
  ['V-20', villager('innkeeper', 'Innkeeper', 'Rose tunic, white apron and a foaming tankard')],
  ['V-21', villager('militia', 'Militia', 'Homespun, leather cap and axe; the cheapest soldier')],
  ['V-22', villager('axeman', 'Axe Fighter', 'Leather armour, round shield and axe')],
  ['V-23', villager('spearman', 'Spearman', 'Leather armour, kettle helm, spear in both hands')],
  ['V-24', villager('bowman', 'Bowman', 'Forest-green hood, leather armour, longbow and quiver')],
  ['V-25', villager('swordsman', 'Swordsman', 'Mail, blue tabard, nasal helm, sword and iron shield')],
  ['V-26', villager('pikeman', 'Pikeman', 'Mail, gold tabard, sallet and long pike')],
  ['V-27', villager('crossbowman', 'Crossbowman', 'Mail, kettle helm, crossbow and quiver')],
  ['V-28', villager('scout', 'Scout', 'Light horseman: leather, round shield and axe on a quick horse')],
  ['V-29', villager('knight', 'Knight', 'Mail and plumed helm, sword and shield, on a horse in a cloth trapper')],
  // ---- trees
  ['T-01', { name: 'Oak, broad', note: 'Short trunk, wide crown', build: (c) => obj(treeModel('oakA', 0), c) }],
  ['T-02', { name: 'Oak, spreading', note: 'Heavier boughs, lower crown', build: (c) => obj(treeModel('oakA', 1), c) }],
  ['T-03', { name: 'Beech, tall', note: 'Long clean trunk, narrow crown', build: (c) => obj(treeModel('oakB', 0), c) }],
  ['T-04', { name: 'Beech, slender', note: 'Forest-grown form', build: (c) => obj(treeModel('oakB', 1), c) }],
  ['T-05', { name: 'Spruce, mature', note: 'Whorled drooping boughs', build: (c) => obj(treeModel('pine', 0), c) }],
  ['T-06', { name: 'Spruce, young', note: 'Shorter with a higher skirt', build: (c) => obj(treeModel('pine', 1), c) }],
  // ---- rocks
  ['T-07', { name: 'Oak, ancient', note: 'Thick trunk, huge crown', build: (c) => obj(treeModel('oakA', 2), c) }],
  ['T-08', { name: 'Oak, low and wide', note: 'Meadow-grown form', build: (c) => obj(treeModel('oakA', 3), c) }],
  ['T-09', { name: 'Beech, high canopy', note: 'Long bare trunk', build: (c) => obj(treeModel('oakB', 2), c) }],
  ['T-10', { name: 'Beech, round', note: 'Compact crown', build: (c) => obj(treeModel('oakB', 3), c) }],
  ['T-11', { name: 'Birch', note: 'Pale trunk, airy crown (tinted pale in the game)', build: (c) => obj(treeModel('birch', 0), c) }],
  ['T-12', { name: 'Birch, young', note: '', build: (c) => obj(treeModel('birch', 1), c) }],
  ['T-13', { name: 'Birch, tall', note: '', build: (c) => obj(treeModel('birch', 2), c) }],
  ['T-14', { name: 'Poplar', note: 'Tall column of upswept boughs', build: (c) => obj(treeModel('poplar', 0), c) }],
  ['T-15', { name: 'Poplar, young', note: '', build: (c) => obj(treeModel('poplar', 1), c) }],
  ['T-16', { name: 'Spruce, tall spire', note: 'Narrow and very tall', build: (c) => obj(treeModel('pine', 2), c) }],
  ['T-17', { name: 'Spruce, bushy', note: 'Short, boughs to the ground', build: (c) => obj(treeModel('pine', 3), c) }],
  ['T-18', { name: 'Shrub, round', note: 'Forest-edge undergrowth', build: (c) => obj(shrubModel(0), c) }],
  ['T-19', { name: 'Shrub, low', note: '', build: (c) => obj(shrubModel(1), c) }],
  ['T-20', { name: 'Shrub, tall', note: '', build: (c) => obj(shrubModel(2), c) }],

  ['R-01', { name: 'Stone outcrop, small', note: 'Quarried by the stonemason', build: (c) => obj(rockModel(0), c) }],
  ['R-02', { name: 'Stone outcrop, medium', note: '', build: (c) => obj(rockModel(1), c) }],
  ['R-03', { name: 'Stone outcrop, large', note: '', build: (c) => obj(rockModel(2), c) }],
  ['R-04', { name: 'Field stone', note: 'Single loose boulder', build: (c) => obj(stoneModel(91, 0.16), c) }],
  ['R-05', { name: 'Standing stone', note: 'Tall spire with a leaning neighbour', build: (c) => obj(rockModel(3), c) }],
  ['R-06', { name: 'Stone shelves', note: 'Low flat slabs', build: (c) => obj(rockModel(4), c) }],
  ['R-07', { name: 'Boulder jumble', note: 'Many small boulders', build: (c) => obj(rockModel(5), c) }],
  ['R-08', { name: 'Great boulder', note: 'One massive stone', build: (c) => obj(rockModel(6), c) }],
  ['R-09', { name: 'Stacked ledges', note: 'Slabs piled on each other', build: (c) => obj(rockModel(7), c) }],
  // ---- ground cover
  ['G-01', { name: 'Meadow grass', note: 'Wind-blown tufts scattered over open ground', build: (c) => ({ object: scatter(grassGeometry(false), c.mats.grass, 900, 1.5, 5) }) }],
  ['G-02', { name: 'Flowering grass', note: 'Tufts with seed heads and wildflowers', build: (c) => ({ object: scatter(grassGeometry(true), c.mats.grass, 900, 1.5, 6) }) }],
  ['G-03', { name: 'Wheat, young', note: 'Field shortly after sowing', build: cropPatch(1) }],
  ['G-04', { name: 'Wheat, ripe', note: 'Ready for harvest', build: cropPatch(5) }],
  // ---- props
  ...[
    ['barrel', 'Barrel', 'Coopered oak with iron hoops'], ['crate', 'Crates', ''], ['sacks', 'Grain sacks', ''],
    ['cart', 'Hand cart, sacks', ''], ['haycart', 'Hand cart, hay', ''], ['logpile', 'Log pile', 'Staked stack of felled trunks'],
    ['firewood', 'Firewood stack', ''], ['choppingblock', 'Chopping block', 'With axe and split billets'],
    ['planks', 'Plank stack', 'Sawn boards stickered to season'], ['stoneblocks', 'Dressed stone', ''],
    ['haystack', 'Haystack', ''], ['fence', 'Wattle fence', 'Woven hazel hurdle'], ['trough', 'Trough & bucket', ''], ['ladder', 'Ladder', ''],
  ].map(([key, name, note], i) => [`P-${String(i + 1).padStart(2, '0')}`, { name, note, build: (c) => obj(propModel(key), c) }]),
  // the benches workshops set up outside (shown at villager scale)
  ...[
    ['anvil', 'Anvil & slack tub', 'Where the smiths forge in the open'], ['sawhorse', 'Sawhorse', 'A board clamped for sawing'],
    ['block', "Butcher's block", ''], ['sacks', 'Flour sacks', "The miller's, one open"], ['table', "Baker's table", 'Loaves and a kneading cloth'],
    ['frame', 'Hide frame', 'A hide laced up for scraping'], ['crucible', 'Casting bed', 'Ingot moulds, one still bright'], ['heap', 'Ore heap', 'Broken small outside the mines'],
  ].map(([key, name, note], i) => [`P-${15 + i}`, { name, note, build: (c) => { const o = obj(stationModel(key), c); o.object.scale.setScalar(2 / 3.5); return o; } }]),
  // the raiders' camp of the second level (at villager scale, like the benches)
  ...[
    ['tent', 'Raider tent', 'Patched canvas with a red skirt, flaps tied back'], ['fire', 'Camp fire', 'Stone ring, a pot on a tripod; the flames are drawn live in the game'],
    ['standard', "Raiders' standard", 'Long red swallow-tailed flag on a tall pole'], ['stakes', 'Stake line', 'Sharpened stakes braced on a log'],
    ['supplies', 'Plunder', 'Casks, chests and sacks, spears stacked against them'],
  ].map(([key, name, note], i) => [`P-${23 + i}`, { name, note, build: (c) => { const o = obj(campModel(key), c); o.object.scale.setScalar(2 / 3.5); return o; } }]),
  // ---- carried goods
  ['C-01', { name: 'Log', note: 'As carried on the shoulder', build: (c) => ({ object: goodsObject('log', c.mats) }) }],
  ['C-02', { name: 'Planks', note: '', build: (c) => ({ object: goodsObject('plank', c.mats) }) }],
  ['C-03', { name: 'Stone block', note: '', build: (c) => ({ object: goodsObject('stone', c.mats) }) }],
  ['C-04', { name: 'Grain sack', note: '', build: (c) => ({ object: goodsObject('grain', c.mats) }) }],
  ['C-05', { name: 'Flour sack', note: 'Pale sack, carried on the shoulder', build: (c) => ({ object: goodsObject('flour', c.mats) }) }],
  ['C-06', { name: 'Bread', note: 'Basket of loaves', build: (c) => ({ object: goodsObject('bread', c.mats) }) }],
  ['C-07', { name: 'Piglet', note: 'Carried in the arms', build: (c) => ({ object: goodsObject('pig', c.mats) }) }],
  ['C-08', { name: 'Sausages', note: 'Basket of links', build: (c) => ({ object: goodsObject('sausage', c.mats) }) }],
  ['C-09', { name: 'Wine cask', note: 'Small cask on the shoulder', build: (c) => ({ object: goodsObject('wine', c.mats) }) }],
  ['C-10', { name: 'Fish', note: 'Basket of fresh fish', build: (c) => ({ object: goodsObject('fish', c.mats) }) }],
  ['C-11', { name: 'Hide', note: 'Rolled raw hide', build: (c) => ({ object: goodsObject('skin', c.mats) }) }],
  ['C-12', { name: 'Leather', note: 'Roll of tanned leather', build: (c) => ({ object: goodsObject('leather', c.mats) }) }],
  ['C-13', { name: 'Coal', note: 'Basket of coal', build: (c) => ({ object: goodsObject('coal', c.mats) }) }],
  ['C-14', { name: 'Iron ore', note: 'Basket of rust-flecked rock', build: (c) => ({ object: goodsObject('ore', c.mats) }) }],
  ['C-15', { name: 'Gold ore', note: 'Basket of gold-flecked rock', build: (c) => ({ object: goodsObject('goldore', c.mats) }) }],
  ['C-16', { name: 'Iron bars', note: 'Three ingots', build: (c) => ({ object: goodsObject('iron', c.mats) }) }],
  ['C-17', { name: 'Gold', note: 'Strongbox of coin', build: (c) => ({ object: goodsObject('gold', c.mats) }) }],
  ['C-18', { name: 'Axes', note: 'Bundle from the weapon workshop', build: (c) => ({ object: goodsObject('axe', c.mats) }) }],
  ['C-19', { name: 'Spears', note: 'Bundle of three', build: (c) => ({ object: goodsObject('spear', c.mats) }) }],
  ['C-20', { name: 'Bows', note: 'Pair of strung bows', build: (c) => ({ object: goodsObject('bow', c.mats) }) }],
  ['C-21', { name: 'Wooden shield', note: 'Iron-bound round shield', build: (c) => ({ object: goodsObject('shield', c.mats) }) }],
  ['C-22', { name: 'Leather armour', note: 'Folded and corded', build: (c) => ({ object: goodsObject('jerkin', c.mats) }) }],
  ['C-23', { name: 'Swords', note: 'Pair in scabbards', build: (c) => ({ object: goodsObject('sword', c.mats) }) }],
  ['C-24', { name: 'Pikes', note: 'Bundle of three', build: (c) => ({ object: goodsObject('pike', c.mats) }) }],
  ['C-25', { name: 'Crossbow', note: '', build: (c) => ({ object: goodsObject('crossbow', c.mats) }) }],
  ['C-26', { name: 'Iron shield', note: '', build: (c) => ({ object: goodsObject('ironshield', c.mats) }) }],
  ['C-27', { name: 'Iron armour', note: 'Folded mail, corded', build: (c) => ({ object: goodsObject('mail', c.mats) }) }],
  // ---- terrain
  ['E-01', { name: 'Meadow ground', note: 'Base grass terrain', build: (c) => ({ object: groundPatch(c), noGround: true }) }],
  ['E-02', {
    name: 'Cobbled road', note: 'Laid by builders, one stone per tile',
    build: (c) => ({
      object: groundPatch(c,
        (ctx, px) => { ctx.lineCap = 'round'; ctx.lineJoin = 'round'; roadPath(ctx, px); ctx.strokeStyle = c.pal.roadEdge; ctx.lineWidth = px * 1.0; ctx.stroke(); ctx.strokeStyle = c.pal.road; ctx.lineWidth = px * 0.78; ctx.stroke(); },
        (ctx, px) => { ctx.lineCap = 'round'; roadPath(ctx, px); ctx.strokeStyle = '#00ff00'; ctx.lineWidth = px * 1.0; ctx.stroke(); ctx.strokeStyle = '#ff0000'; ctx.lineWidth = px * 0.74; ctx.stroke(); }),
      noGround: true,
    }),
  }],
  ['E-03', {
    name: 'Trodden earth', note: 'Planned roads, building plots and yards',
    build: (c) => ({
      object: groundPatch(c,
        (ctx, px) => { ctx.fillStyle = c.pal.dirt; ctx.beginPath(); ctx.ellipse(3 * px, 3 * px, 2 * px, 1.6 * px, 0.3, 0, 7); ctx.fill(); },
        (ctx, px) => { ctx.fillStyle = '#00ff00'; ctx.beginPath(); ctx.ellipse(3 * px, 3 * px, 2 * px, 1.6 * px, 0.3, 0, 7); ctx.fill(); }),
      noGround: true,
    }),
  }],
  ['E-04', {
    name: 'Water', note: 'Lake surface over a sandy bed',
    build: (c) => {
      const group = new THREE.Group();
      const bed = groundPatch(c, (ctx, px) => { ctx.fillStyle = c.pal.sand; ctx.fillRect(0, 0, 6 * px, 6 * px); ctx.fillStyle = c.pal.lakebed; ctx.beginPath(); ctx.ellipse(3 * px, 3 * px, 2.3 * px, 1.9 * px, 0, 0, 7); ctx.fill(); },
        (ctx, px) => { ctx.fillStyle = '#00ff00'; ctx.fillRect(0, 0, 6 * px, 6 * px); });
      const p = bed.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const r = Math.hypot(p.getX(i) / 2.5, p.getZ(i) / 2.1);
        p.setY(i, -0.45 * Math.max(0, 1 - r * r));
      }
      bed.geometry.computeVertexNormals();
      const water = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6).rotateX(-Math.PI / 2), makeWaterMaterial(c.pal));
      water.material.normalMap.repeat.set(12, 12);
      water.position.y = -0.09;
      group.add(bed, water);
      group.position.y = 0.47;
      // earth skirt, so the sunken bed reads as a cut-away block
      const earth = new THREE.MeshStandardMaterial({ color: '#4a3c2c', roughness: 1 });
      for (const [x, z, w, d] of [[0, 2.99, 6, 0.02], [0, -2.99, 6, 0.02], [2.99, 0, 0.02, 6], [-2.99, 0, 0.02, 6]]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 0.48, d), earth);
        wall.position.set(x, -0.235, z);
        group.add(wall);
      }
      return { object: group, noGround: true };
    },
  }],
  // ---- materials
  ...[
    ['plaster', 'Lime plaster'], ['masonry', 'Rubble masonry'], ['rock', 'Natural stone'], ['bark', 'Bark'], ['wood', 'Oak timber', '#8d7862'],
    ['planks', 'Weathered boards', '#a8a094'], ['roofTile', 'Clay roof tile'], ['thatch', 'Thatch'], ['shingle', 'Wooden shingles', '#a8967c'],
    ['shingle', 'Slate', '#8b9097'], ['fabric', 'Woven cloth', '#8a7450'], ['iron', 'Wrought iron', '#8a8d92'],
  ].map(([key, name, tint], i) => [`M-${String(i + 1).padStart(2, '0')}`, { name, note: 'Shown on a cube and a sphere', build: swatch(key, tint) }]),
];

export const ASSETS = LIST.map(([id, a]) => ({ id, group: id[0], ...a }));
