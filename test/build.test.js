import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from '../build.js';

test('copies the site and real mocks, without the template or render folders', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mock-hub-'));
  for (const file of ['site/index.html', 'mocks/_template/index.html', 'mocks/card/index.html', 'mocks/card/assets/a.png', 'mocks/card/render/tool.html']) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), 'x');
  }
  build(root);
  const has = (file) => fs.existsSync(path.join(root, 'dist', file));
  assert.ok(has('index.html') && has('mocks/card/index.html') && has('mocks/card/assets/a.png'));
  assert.ok(!has('mocks/_template') && !has('mocks/card/render'));
  const data = JSON.parse(fs.readFileSync(path.join(root, 'dist', 'mocks.json'), 'utf8'));
  assert.equal(data.live, false);
  assert.deepEqual(data.mocks.map((m) => m.name), ['card']);
});
