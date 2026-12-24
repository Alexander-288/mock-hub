// Makes a static copy of the hub in dist/ for GitHub Pages
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listMocks } from './server.js';

export function build(root, out = path.join(root, 'dist')) {
  const mocks = listMocks(path.join(root, 'mocks'));
  fs.rmSync(out, { recursive: true, force: true });
  fs.cpSync(path.join(root, 'site'), out, { recursive: true });
  for (const { name } of mocks) {
    const from = path.join(root, 'mocks', name);
    fs.cpSync(from, path.join(out, 'mocks', name), {
      recursive: true,
      filter: (file) => file !== path.join(from, 'render'),
    });
  }
  fs.writeFileSync(path.join(out, 'mocks.json'), JSON.stringify({ live: false, mocks }));
  return mocks;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const mocks = build(path.dirname(fileURLToPath(import.meta.url)));
  console.log(`Built dist/ with ${mocks.length} mock(s)`);
}
