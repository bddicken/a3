import { defineConfig } from 'vite';

// Two pages: the game (index.html) and the asset library (assets.html).
export default defineConfig({
  build: { rollupOptions: { input: { main: 'index.html', assets: 'assets.html' } } },
});
