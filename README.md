<p align="center">
  <img src="public/emblem.svg" alt="Axe &amp; Acre emblem" width="128" />
</p>

<h1 align="center">Axe &amp; Acre</h1>

A medieval village-building and battle game that runs in the browser. Build a village, feed it, arm it, and fight through a fourteen-mission campaign.

```sh
npm install
npm run dev     # http://localhost:5183
```

A [native Apple Silicon version](native/README.md) uses Unity HDRP and the same simulation.

## The game

- **Economy.** Fell trees, quarry stone, lay roads, and chain farm to mill to bakery. Carriers haul every good by hand.
- **War.** Smith arms, muster soldiers at the barracks, and lead squads against raider camps. Wall your own castle, and breach the enemy's with catapults and rams.
- **Campaign.** Fourteen missions, from *The First Hearth* to *The Ember Strait*. Progress saves in the browser.

## Dragon riders

Choose **XIV · The Ember Strait** on the campaign board or open [the mission on the local dev server](http://localhost:5183/?level=14). You start with one rider and a stocked Dragon Farm. Select the nest by the blue spire and choose **Raise dragon**. Each egg needs two coal, two pigs and one leather. It hatches after one minute of game time. The hatchling grows for another two and a half minutes before its rider takes off. Build more farms under **Workshops** to raise several at once.

Press **1** to select the first rider. Click open ground or water to fly, or an enemy squad or building to attack. Dragons can cross walls and burn groups of soldiers. Archers, crossbowmen, towers and other dragons can bring them down. Destroying the red nest stops new raids.

## Controls

| Input | Action |
| --- | --- |
| Drag | Pan |
| Scroll | Zoom |
| Right-drag, `Q` `E` | Turn |
| `W` `A` `S` `D` | Move |
| `Y` with one rider selected | Follow the flight, or leave Follow. Panning also leaves Follow |
| `G` with riders selected | Return to a friendly Dragon Farm to heal |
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
