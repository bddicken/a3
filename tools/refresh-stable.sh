#!/bin/sh
# Rebuild the stable play copy of the game (served at http://localhost:5190 by the "game-stable" server)
# from the source as it is right now. The copy lives outside the project, in ../kam-stable, so that the dev
# servers do not see it change. A game already open in the browser keeps running the old copy until the page
# is reloaded.
cd "$(dirname "$0")/.." && npx vite build --outDir ../kam-stable --emptyOutDir
