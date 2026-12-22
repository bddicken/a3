# Axe & Acre for Apple Silicon

This Unity 6 HDRP desktop version shares the browser game's world, campaign, pathfinding, production, combat and save code. Unity runs the camera, animation, audio and 3D rendering. Apple’s JavaScriptCore executes the same simulation code as the browser game. The shipped Mac player uses the original HTML, CSS and UI scripts in a transparent WebKit layer over Unity’s Metal view. Everything runs offline in one window. The Unity editor retains a simpler debugging HUD.

## Playing

Get the [Mac playtest and opening instructions](https://github.com/bddicken/a3/releases) for Apple silicon, macOS 12 or later. Playtests have a local signature and no Apple notarization. See [Releasing a Mac build](RELEASING.md) to prepare a new download.

Open the local build from the repository root.

```sh
open "native/Build/Axe & Acre.app"
```

The title opens on the last campaign mission played, or The First Hearth on first launch. All sixteen missions are available from the start. Mission XIV, **The Ember Strait**, starts with a dragon rider and a farm where you can raise another. Missions XV, **The Iron Isle**, and XVI, **The Red Admiral**, are played over water. In the first you build a shipyard and fetch iron from another island. In the second you launch a galleon against an enemy fleet. [Ships](../README.md#ships) lists what each kind is for. Choose **Village** to explore a developed settlement, **Battle** for a field battle or **Siege** for siege combat. These three sandboxes do not save progress.

| Input | Action |
| --- | --- |
| M, or the gear followed by Menu | Open the campaign and settings menu |
| Drag, WASD or arrows | Pan |
| Pinch or scroll with two fingers over the map, mouse wheel, or + / − | Zoom between close details and a map overview |
| + / − and the slider below the chest or objectives | Change zoom without a gesture |
| House button, Home or 0 | Return to the map's initial camera |
| Q / E, right drag | Rotate, or tilt by dragging vertically |
| Space or the speed buttons | Pause, resume, or play at 1×, 2× or 4× |
| Select a building in the toolbar, then click the ground | Place it. Hold Shift to keep placing |
| R, then drag | Plan a road. Hold Shift to remove roads |
| V, then drag | Plan stone walls where available. Hold Shift to remove walls |
| Click a building | Inspect, train, recruit, trade, order goods or demolish where applicable |
| Shift while changing an order | Change the order by five |
| Click a squad, then click a destination, enemy or fortification | March, attack or raze |
| Shift-click | Add or remove a friendly squad, or storm an enemy |
| Click a squad, then click a cog | Go aboard |
| Click a ship, then click open water or an enemy | Sail there or attack |
| Click a cog with soldiers aboard, then click the shore | Land them |
| Click a cog, then click a quay | Fetch goods to and fro until told otherwise |
| 1–9, Tab, F | Choose a squad, cycle squads or select the army. Press F again for the fleet |
| H, C, X, L, [ and ] | Halt, storm, split, link or change ranks |
| Y while a dragon squad or a ship is selected | Follow it. Pan or press Y again to leave Follow |
| G while a dragon squad is selected | Recall the rider to the roost |
| G while a ship is selected | Return to a friendly shipyard for repairs |
| L while a laden cog is selected | Land her soldiers at the nearest shore |
| Esc | Cancel a tool or selection, leave Models, or go back from Settings to the mission board |
| F1 | Hide or restore the HUD. On open maps this also allows a lower tilt and full-circle orbit. The second press restores the previous viewing angles |

The gold rings show your selection. Point at an open tile to preview a destination, or an enemy to highlight the target in red. A shrinking ring confirms a click even while paused. A chosen ship has a gold line round her hull and her course drawn on the water ahead of her. Select a rider and a ground squad together to send them to the same point. The troops keep their relative formation and the rider flies directly to the mark.

Open **Settings** on the title board or the gear during play to adjust sound, resolution, terrain detail, lighting and anti-aliasing. **Auto** starts each map at full detail, lowers resolution first under sustained load and brings detail back as performance recovers. It keeps grass and wildflowers even on its lowest setting. Choose **Low** terrain manually to hide them.

The sandboxes also have time and character size sliders.

### Models

Choose **Models** on the mission board. Search by name or ID, use the arrow keys to browse, or click an entry in the list. Try T-07 for an ancient oak or S-02 for a cutter. Drag to turn the model and stop automatic rotation. **Turntable** restarts it. Right-drag to pan. Pinch, scroll or use + / − to zoom. Home, 0 or the house button recentres the model and resets zoom. Space pauses and resumes the pose.

Select V-01, the carrier, and choose a load from **Carry**. Use **Collect**, **Walk** and **Set down** to see how a basket, a sack or a bundle of timber changes the way the carrier moves. Selecting **Nothing** frees both hands.

Try **Grass** for a field outside the castle or **Grey** for a plain studio. **Hall** brings back the brass compass and banners. The light slider changes the time of day in the viewer only. **Builder for scale** places a builder beside a building at the current character scale. Use the arrows beside the title to switch looks and the buttons below to play an action. Escape or **Back to game** leaves Models.

### Along the shore

Mission VII opens by a fishing village. Zoom in just east of the fishery by day to watch a pair of sandpipers dodge the foam. Set terrain detail to High or above to see them. Mission XIV has steep sea stacks where the spray rises above the waves. Look under the slipway in XVI for eddies around the timbers. The town sandbox has a quiet pond near its northeastern headland.

The tide, beach objects and birds are decorative. The original map determines where units can walk, ships can sail and builders can work.

Launch directly into a map with `open "native/Build/Axe & Acre.app" --args -acreMap level7`. Other names are `level1` through `level16`, `town`, `battle`, and `siege`.

Campaign saves are separate from browser storage. Each mission has a JSON file under Unity's `Application.persistentDataPath`, normally `~/Library/Application Support/Axe and Acre/Axe & Acre/`. The player saves the camera and completed goals with the world every ten seconds, when changing maps, on loss of focus and on exit. Losing clears the current attempt. A separate completion marker survives a restart. Clearing campaign saves from the menu requires a second click and removes both the attempts and the completion markers. The native menu and controls are adapted for desktop. The tests cover representative play and do not establish equivalence for every possible playthrough.

## Building from source

Use macOS on Apple Silicon, an activated Unity editor matching [ProjectVersion.txt](ProjectSettings/ProjectVersion.txt) with Mac build support, Blender 5.3, Xcode Command Line Tools and Node.js with npm. The current project was built with Node 26. The script looks for Unity Hub editors and Blender under both `~/Applications` and `/Applications`. Set `UNITY` and `BLENDER` to absolute executable paths for other installations. Close this Unity project in the editor before running the batch build.

```sh
npm ci
native/build.sh
native/verify.sh
```

The first command installs the repository's locked dependencies. The build compiles the models, uses Blender in background mode, generates the HDRP shader against the installed editor, renders the score and sound banks using macOS audio tools, renders model thumbnails and bundles the rules. It runs the comparison tests and Unity integration checks before producing the app. The generated resources, Unity caches and player are excluded from Git. A first shader import can take several minutes.

| Command | Use |
| --- | --- |
| `native/build.sh bake` | Refresh resources before opening the project in Unity and playing the Kingsbridge scene |
| `native/build.sh player` | Rebundle gameplay, run the checks and rebuild after changing C# or simulation code |
| `native/build.sh test` | Rebundle and run native comparison and Unity integration checks |
| `npm test` | Run the original game tests |
| `native/verify.sh preview/run1` | Launch the built player, capture representative views, load every map, check errors, benchmark and exit |

By default verification uses `native/Build/Axe & Acre.app`. To test a separate copy, point `ACRE_APP` at its app bundle. For example, this checks a local play-test copy with all optional checks enabled.

```sh
ACRE_APP="$PWD/native/Build-Playtest/Axe & Acre.app" \
ACRE_VERIFY_LIBRARY=1 ACRE_VERIFY_SOUND=1 ACRE_VERIFY_WIND=1 \
ACRE_VERIFY_SURF=1 ACRE_VERIFY_PLACEMENT=1 ACRE_TIMINGS=1 native/verify.sh preview/playtest
```

`ACRE_VERIFY_PLACEMENT=1` adds a short survey of road and building tools. It checks a bend, an untouched hover tile, removal, a six-tile sawmill and blocked sites. Look under `placement.*` for the day, night and zoom samples.

The verification player opens a visible window with saves disabled. It visits all sixteen missions, changes and restores volume from the title board, checks the market, model viewer, flight controls and dragon farm, and issues march and attack orders while paused. Then it lays down a ship, sails one, sends her against another and carries soldiers to a beach. It captures the actual WebKit interface over matching Metal frames. Its gesture tests send synthetic scroll, pinch and wheel samples through the macOS input handlers. Check a physical trackpad separately.

Four 120-frame samples measure the town in high detail, the town in performance mode, an automated 4× field battle and a ship under way. All include the HUD and use display sync. See the player log for frame-time percentiles. The average includes frame pacing and any stalls. Set `WIDTH` and `HEIGHT` to override 1440 × 900. The player log and screenshots go to the supplied directory. Unity batch logs go to `native/Logs`.

Set `ACRE_TIMINGS=1` for per-frame timings in milliseconds, including the simulation, map, buildings, people, effects, sound and interface. The `Other` column includes presentation, engine work and waiting for the display. It is not a GPU timer. The `gc` column counts managed collections.

Run `ACRE_VERIFY_SOUND=1 native/verify.sh preview/sound` to exercise the mixer at a fixed simulation step of 1/60 second. Audio renders in memory with no speaker output. The default check skips audio.

Set `ACRE_VERIFY_LIBRARY=1` to visit every entry in the model viewer, check its thumbnail and selection, and save sample views. The standard checks also exercise the order pointers and try several loads in the carrier’s hands.

Use `ACRE_VERIFY_WIND=1 native/verify.sh preview/wind` to check wind and moving shade. The second run holds the camera and daylight steady in Battle and The First Hearth, with a third view just above the grass. It measures changes in brightness across 168 patches, each 32 pixels square. In the close view it also checks that the blades still move. The fixed 1440 × 900 captures take about 230 MB.

Use `ACRE_VERIFY_SURF=1 native/verify.sh preview/coast` to check three shorelines with the music off. The test tracks foam crossing two strips toward a beach, checks for spray in front of a cliff and compares the surf with a sheltered pond. It also checks the length, volume and peaks of all three stereo recordings. Allow about 300 MB for these captures. You can combine the verification flags.

Add `ACRE_TIMINGS=1` to the surf check to measure seven [camera moves](Tests/coast.json), including a cutter exploring the channel in XVI. Each run saves a still at either end of the move and samples 120 frames in between with the HUD hidden. The log records how many scattered objects were submitted at the end of the sample. This count excludes grass, trees, characters and buildings.

## Recording a scene

[Film.cs](Assets/Scripts/Film.cs) accepts a JSON list of camera takes with the HUD hidden. Use both flags to protect campaign saves. The player captures PNG frames and, when requested, a stereo WAV per take. Here is a five-second orbit of the keep.

```sh
mkdir -p preview/keep
cat > preview/keep.json <<'JSON'
{"fps":30,"audio":true,"warmup":20,"takes":[
  {"map":"town","name":"keep","x":33.5,"z":14,"lift":3.4,"dist":21,
   "pitch":0.32,"yaw":0.24,"turn":0.47,"day":0.39,"rate":1,"frames":150}
]}
JSON
"native/Build/Axe & Acre.app/Contents/MacOS/Axe _ Acre" \
  -screen-fullscreen 0 -screen-width 1440 -screen-height 900 \
  -acreShots "$PWD/preview/keep" -acreFilm "$PWD/preview/keep.json"
```

Give each take a unique name. Position and distance use map tiles, angles use radians and `day` is a fraction of a full cycle. `advance` runs the simulation for a number of seconds before the shot. Set `rate` to 1 for live action or 0 to hold the simulation. Use `every` at the top level to keep every nth frame and `dry` to omit music from a sound recording. Keep `fps` between 24 and 60.

## Where to work

- [Pipeline/interface.mjs](Pipeline/interface.mjs) bundles the browser game's interface. [controller.js](Interface/controller.js) updates those panels from [Desktop.cs](Assets/Scripts/Desktop.cs). [Interface.m](Mac/Interface.m) hosts them, routes map gestures and handles Retina scaling.
- [Pipeline/simulation.js](Pipeline/simulation.js) exposes the original simulation to [Simulation.cs](Assets/Scripts/Simulation.cs) using commands and snapshots. Change shared rules in the original sources.
- [Tests/rules.test.mjs](Tests/rules.test.mjs) compares the bundle with direct game calls. [Check.cs](Assets/Editor/Check.cs) exercises the compiled C# bridge and JavaScriptCore.
- [Pipeline/models.mjs](Pipeline/models.mjs) bakes the meshes and rigs. [regalia.mjs](Pipeline/regalia.mjs), [curtain.mjs](Pipeline/curtain.mjs) and [guild.mjs](Pipeline/guild.mjs) dress the castles and workshops. [costume.mjs](Pipeline/costume.mjs) and [performance.mjs](Pipeline/performance.mjs) dress and animate the townspeople and soldiers. [drake.mjs](Pipeline/drake.mjs) uses the shared dragon model and poses.
- [fleet.mjs](Pipeline/fleet.mjs) bakes the ships and what stands in the water beside a harbour building, from the shared models in [ships.js](../src/bld/ships.js) and [harbour.js](../src/bld/harbour.js). `node native/Pipeline/models.mjs --fleet` bakes only those. [Fleet.cs](Assets/Scripts/Fleet.cs) floats, heels and sinks them, [Harbour.cs](Assets/Scripts/Harbour.cs) builds jetties and slipways, [Wakes.cs](Assets/Scripts/Wakes.cs) draws what they leave on the water and [Seamarks.cs](Assets/Scripts/Seamarks.cs) the lines that show orders. [FleetCheck.cs](Assets/Scripts/FleetCheck.cs) holds their checks. Add `-acreCheck 100` to `-acreShots` to run those alone.
- [workshop.py](Pipeline/workshop.py) builds the Blender assets. [surfaces.mjs](Pipeline/surfaces.mjs) extends the installed HDRP Lit passes with wind, terrain and sea shading. The [game credits](../README.md#credits) cover the source textures.
- [SurfField.cs](Assets/Scripts/SurfField.cs) measures exposure to open water and the distance from the beach. [Reef.cs](Assets/Scripts/Reef.cs) traces the contact of the water with wet rock faces, jetty piles and slipways. [breaker.hlsl](Pipeline/breaker.hlsl) drives crest timing, spray, hull movement and local wave sounds. Change the shader source and run the full bake to regenerate its C# counterpart.
- [audio.mjs](Pipeline/audio.mjs) renders four synchronized arrangements, the victory and loss cues and effects. [Music.cs](Assets/Scripts/Music.cs) follows the shore, daylight and battles. The [recording credits and licences](Pipeline/Orchestra/README.md) include links to Versilian Studios' two CC0 sample libraries.
- [Village.cs](Assets/Scripts/Village.cs) owns the game loop, camera, input and save lifecycle. [Actors.cs](Assets/Scripts/Actors.cs), [Landscape.cs](Assets/Scripts/Landscape.cs) and [Atmosphere.cs](Assets/Scripts/Atmosphere.cs) render the world.

The macOS player is a local development build. A port to another operating system needs a compatible simulation host, a replacement for the AppKit control layer and changes to the macOS asset conversion tools.
