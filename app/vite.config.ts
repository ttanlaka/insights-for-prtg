import { readFileSync, writeFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// @ts-ignore: plain JavaScript
import { notices } from './notices.mjs';

/** Everything ends up in one file, dashboard.html, so users need nothing but Windows. The licences travel with it. */
const finish = () => {
  const text = notices(); writeFileSync('../THIRD-PARTY-NOTICES.txt', text);
  writeFileSync('../dashboard.html', `${readFileSync('dist/index.html', 'utf8').trimEnd()}\n<!--\n${text.replace(/--(!?)>/g, '- -$1>')}-->\n`);
};
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile(), { name: 'finish', closeBundle: finish }],
  build: { assetsInlineLimit: 1e8, chunkSizeWarningLimit: 2000 },
});
