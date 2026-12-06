import { defineConfig } from 'vite';

// base './' — игра работает и с GitHub Pages (https://<user>.github.io/pixel-game/), и локально.
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  server: { port: 5173 },
});
