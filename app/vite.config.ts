import { copyFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Everything ends up in one file, dashboard.html, so users need nothing but Windows.
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile(), { name: 'copy', closeBundle: () => copyFileSync('dist/index.html', '../dashboard.html') }],
  build: { assetsInlineLimit: 1e8, chunkSizeWarningLimit: 2000 },
});
