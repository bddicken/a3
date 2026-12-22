<p align="center">
  <img src="public/emblem.svg" alt="Axe &amp; Acre emblem" width="128" />
</p>

<h1 align="center">Axe &amp; Acre</h1>

A medieval village-building and battle game that runs in the browser. Build a village, feed it, arm it, and fight through a sixteen-mission campaign by land and sea.

```sh
npm install
npm run dev     # http://localhost:5183
```

[Download for Mac](https://benjdd.com/a3/mac/) or [build the native version](native/README.md). It uses Unity HDRP and the same simulation. Playtests require Apple silicon and macOS 12 or later and are not notarized by Apple.

## The game

- **Economy.** Fell trees, quarry stone, lay roads, and chain farm to mill to bakery. Carriers haul every good by hand.
- **War.** Smith arms, muster soldiers at the barracks, and lead squads against raider camps. Wall your own castle, and breach the enemy's with catapults and rams.
- **The sea.** Build a shipyard on the shore. Cogs carry soldiers and goods between islands. Cutters and galleons fight with cannons.
- **Campaign.** Sixteen missions, from *The First Hearth* to *The Red Admiral*. Progress saves in the browser.

## Dragon riders

Choose **XIV · The Ember Strait** on the campaign board or open [the mission on the local dev server](http://localhost:5183/?level=14). You start with one rider and a stocked Dragon Farm. Select the nest by the blue spire and choose **Raise dragon**. Each egg needs two coal, two pigs and one leather. It hatches after one minute of game time. The hatchling grows for another two and a half minutes before its rider takes off. Build more farms under **Workshops** to raise several at once.

Press **1** to select the first rider. Click open ground or water to fly, or an enemy squad or building to attack. Dragons can cross walls and burn groups of soldiers. Archers, crossbowmen, towers and other dragons can bring them down. Destroying the red nest stops new raids.

## Ships

Choose **XV · The Iron Isle** or **XVI · The Red Admiral** on the campaign board, or open [the first](http://localhost:5183/?level=15) or [the second](http://localhost:5183/?level=16) on the local dev server.

Build a **Shipyard**, under **Workshops**, where deep water comes close to the shore. Select it and choose a ship. Carriers bring the planks and iron, the ship takes shape on the slipway and then slides into the sea.

| Ship | Cost | Time | Use |
| --- | --- | --- | --- |
| Cog | 10 planks | 55 s | Carries 16 soldiers or 12 loads of goods. No guns |
| Cutter | 8 planks, 2 iron | 60 s | Small and fast. Two light guns a side |
| Galleon | 22 planks, 8 iron | 130 s | Slow and strong. Five heavy guns a side |

- **Sail.** Select a ship and click open water. Ships find their own way round the land.
- **Carry soldiers.** Select the soldiers and click a cog to go aboard. Then select the cog and click the shore where they should land.
- **Carry goods.** Select a cog and click a **Quay** on another island. She goes to and fro with the goods waiting there until she gets another order.
- **Fight.** Click an enemy ship, squad or building near the water. The guns are along the sides, so a warship turns her broadside to the target.
- **Repair.** Click your own shipyard, or press `G`.

A **Shore Battery**, under **Town**, fires only on ships and reaches further than any of them. Archers, crossbowmen and dragons can hit ships too.

## Controls

| Input | Action |
| --- | --- |
| Drag | Pan |
| Scroll | Zoom |
| Right-drag, `Q` `E` | Turn |
| `W` `A` `S` `D` | Move |
| `Y` with one rider or ship selected | Follow it, or leave Follow. Panning also leaves Follow |
| `G` with riders selected | Return to a friendly Dragon Farm to heal |
| `G` with ships selected | Return to a friendly shipyard for repairs |
| `L` with a laden cog selected | Land her soldiers at the nearest shore |
| `F` | Select the army. Press it again for the fleet |
| `R` | Road |
| `Space` | Pause |
| `Esc` | Cancel |

## Development

| Command | Does |
| --- | --- |
| `npm run dev` | Dev server on port 5183 |
| `npm run build` | Production build to `dist/` |
| `npm run build:site` | The build published at [benjdd.com/a3](https://benjdd.com/a3/): Vercel runs it on every push to `main` |
| `npm test` | Tests in `tools/` |
| `npm run bake:audio` | Re-bake the synthesized audio |

Two pages: the game (`index.html`) and the asset library (`assets.html`), which shows every model in the game.

Built with [three.js](https://threejs.org) and [Vite](https://vite.dev). Models are generated in code; there are no model files. Source is in `src/`, levels in `src/levels/`, simulators and tests in `tools/`.

## Credits

Surface textures from [Poly Haven](https://polyhaven.com) (CC0).
