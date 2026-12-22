import { defineConfig } from 'vite';

// The download page works on Macs that can't run the WebGL game.
export default defineConfig({
  build: { rollupOptions: { input: { main: 'index.html', assets: 'assets.html', mac: 'mac/index.html' } } },
});
