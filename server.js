import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.PORT) || 4400;

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webm': 'video/webm',
};

// "checkout-form" -> "Checkout form"
function toTitle(slug) {
  const text = slug.replace(/[-_]+/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function readInfo(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) ?? {};
  } catch {
    return {};
  }
}

export function listMocks(dir) {
  if (!fs.existsSync(dir)) return [];
  const mocks = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || /^[._]/.test(entry.name)) continue;
    const folder = path.join(dir, entry.name);
    const files = fs.readdirSync(folder).filter((f) => f.endsWith('.html'));
    if (!files.length) continue;
    files.sort((a, b) => (b === 'index.html') - (a === 'index.html') || a.localeCompare(b));
    const info = readInfo(path.join(folder, 'mock.json'));
    mocks.push({
      name: entry.name,
      title: String(info.title || toTitle(entry.name)),
      group: String(info.group || 'Mocks'),
      pages: files.map((file) => ({
        file,
        title: file === 'index.html' ? 'Main' : toTitle(file.slice(0, -5)),
      })),
    });
  }
  return mocks.sort((a, b) => a.group.localeCompare(b.group) || a.title.localeCompare(b.title));
}

// Returns null for anything outside site/ and mocks/
export function resolveFile(root, urlPath) {
  let clean;
  try {
    clean = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (clean.includes('\0')) return null;
  const inMocks = clean.startsWith('/mocks/');
  const base = path.join(root, inMocks ? 'mocks' : 'site');
  const rest = inMocks ? clean.slice('/mocks/'.length) : clean.slice(1);
  const file = path.resolve(base, rest || 'index.html');
  return file.startsWith(base + path.sep) && fs.existsSync(file) ? file : null;
}

export function createServer(root) {
  const mocksDir = path.join(root, 'mocks');
  fs.mkdirSync(mocksDir, { recursive: true });
  const clients = new Set();

  // Collect changes briefly so one save sends one event
  const changed = new Set();
  let timer;
  const notify = (name) => {
    changed.add(name);
    clearTimeout(timer);
    timer = setTimeout(() => {
      const data = JSON.stringify([...changed]);
      changed.clear();
      for (const res of clients) res.write(`data: ${data}\n\n`);
    }, 120);
  };
  const watchers = [
    fs.watch(mocksDir, { recursive: true }, (_, file) => notify(file ? file.split(/[\\/]/)[0] : '')),
    fs.watch(path.join(root, 'site'), () => notify('/site')),
  ];
  for (const w of watchers) w.on('error', (err) => console.error('Watch error:', err.message));

  const server = http.createServer((req, res) => {
    const urlPath = req.url.split('?')[0];
    if (urlPath === '/mocks.json') {
      res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ live: true, mocks: listMocks(mocksDir) }));
    }
    if (urlPath === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
      res.write('\n');
      clients.add(res);
      return req.on('close', () => clients.delete(res));
    }
    const file = resolveFile(root, urlPath);
    if (!file || !fs.statSync(file).isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('Not found');
    }
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  });
  server.on('close', () => watchers.forEach((w) => w.close()));
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = createServer(path.dirname(fileURLToPath(import.meta.url)));
  server.on('error', (err) => {
    if (err.code !== 'EADDRINUSE') throw err;
    console.error(`Port ${PORT} is in use. The hub is probably already running: http://localhost:${PORT}`);
    process.exit(1);
  });
  server.listen(PORT, 'localhost', () => console.log(`mock-hub: http://localhost:${PORT}`));
}
