import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { listMocks, resolveFile } from '../server.js';

function setup(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mock-hub-'));
  for (const [name, text] of Object.entries(files)) {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }
  return root;
}

test('lists title, group and pages with index first', () => {
  const root = setup({
    'mocks/pricing/mock.json': '{"title":"Pricing","group":"Shop"}',
    'mocks/pricing/checkout-form.html': '',
    'mocks/pricing/index.html': '',
  });
  assert.deepEqual(listMocks(path.join(root, 'mocks')), [{
    name: 'pricing', title: 'Pricing', group: 'Shop',
    pages: [{ file: 'index.html', title: 'Main' }, { file: 'checkout-form.html', title: 'Checkout form' }],
  }]);
});

test('broken or missing mock.json falls back to the folder name', () => {
  const root = setup({
    'mocks/bad-json/mock.json': '{oops', 'mocks/bad-json/index.html': '',
    'mocks/no-json/index.html': '',
    'mocks/null-json/mock.json': 'null', 'mocks/null-json/index.html': '',
  });
  assert.deepEqual(listMocks(path.join(root, 'mocks')).map((m) => m.title), ['Bad json', 'No json', 'Null json']);
});

test('skips the template and folders without HTML', () => {
  const root = setup({ 'mocks/_template/index.html': '', 'mocks/empty/mock.json': '{}' });
  assert.deepEqual(listMocks(path.join(root, 'mocks')), []);
});

test('missing mocks folder gives an empty list', () => {
  assert.deepEqual(listMocks(path.join(setup({}), 'mocks')), []);
});

test('serves only site and mocks files', () => {
  const root = setup({ 'site/index.html': '', 'mocks/a/index.html': '', 'server.js': '' });
  assert.equal(resolveFile(root, '/'), path.join(root, 'site', 'index.html'));
  assert.equal(resolveFile(root, '/mocks/a/index.html'), path.join(root, 'mocks', 'a', 'index.html'));
  for (const bad of ['/../server.js', '/mocks/../server.js', '/mocks/..%2fserver.js', '/mocks/..%5cserver.js', '/%zz']) {
    assert.equal(resolveFile(root, bad), null, bad);
  }
});
