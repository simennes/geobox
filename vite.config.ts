import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root: `${projectRoot}src/client`,
  envDir: projectRoot,
  build: { outDir: `${projectRoot}dist/client`, emptyOutDir: true },
  plugins: [react(), tailwindcss()],
});
