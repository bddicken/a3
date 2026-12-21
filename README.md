<p align="center">
  <img src="public/emblem.svg" alt="Axe &amp; Acre emblem" width="128" />
</p>

<h1 align="center">Axe &amp; Acre</h1>

A medieval village-building and battle game that runs in the browser. Build a village, feed it, arm it, and fight through a thirteen-mission campaign.

```sh
npm install
npm run dev     # http://localhost:5183
```

## The game

- **Economy.** Fell trees, quarry stone, lay roads, and chain farm to mill to bakery. Carriers haul every good by hand.
- **War.** Smith arms, muster soldiers at the barracks, and lead squads against raider camps. Wall your own castle, and breach the enemy's with catapults and rams.
- **Campaign.** Thirteen missions, from *The First Hearth* to *The Black Keep*. Progress saves in the browser.

## Controls

| Input | Action |
| --- | --- |
| Drag | Pan |
| Scroll | Zoom |
| Right-drag, `Q` `E` | Turn |
| `W` `A` `S` `D` | Move |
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
