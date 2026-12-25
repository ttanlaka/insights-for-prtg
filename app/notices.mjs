// Collects the licences of all packages that end up inside dashboard.html. The build runs this.
import fs from 'node:fs';

const at = (name, file) => new URL(`node_modules/${name}/${file}`, import.meta.url), info = (name) => JSON.parse(fs.readFileSync(at(name, 'package.json'), 'utf8'));

export function notices() {
  // Tailwind is only used for the build, but part of its base styles is in the page.
  const found = new Set(['tailwindcss']), add = (name) => { if (name.startsWith('@types/') || found.has(name)) return; found.add(name); Object.keys(info(name).dependencies ?? {}).forEach(add); };
  Object.keys(JSON.parse(fs.readFileSync(new URL('package.json', import.meta.url), 'utf8')).dependencies).forEach(add);
  const parts = [...found].sort().map((name) => {
    const { version, license } = info(name), file = fs.readdirSync(at(name, '')).find((f) => /^licen[cs]e/i.test(f));
    if (!file) throw new Error(`${name} has no licence file. Please check it by hand.`);
    return `${'='.repeat(70)}\n${name} ${version} (${license})\n${'='.repeat(70)}\n\n${fs.readFileSync(at(name, file), 'utf8').replace(/\r\n/g, '\n').trim()}\n`;
  });
  return `Insights for PRTG is under the MIT License, see LICENSE.\nThe app page contains parts of these packages. Thank you to their authors.\n\n${parts.join('\n')}`;
}
