const { test, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startLocalServer } = require('../local-server');
const { normalizeServerUrl } = require('../config');

let webRoot;
let backend;
let local;
let serverUrl;
const LOCAL = 'http://127.0.0.1:';

before(async () => {
  webRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sv-web-'));
  fs.writeFileSync(path.join(webRoot, 'index.html'), '<html>app</html>');
  fs.writeFileSync(path.join(webRoot, 'main-ABCDEFGH.js'), 'console.log(1)');

  // Fake central server: echoes the path it received.
  backend = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ path: req.url, method: req.method, origin: req.headers.origin }));
  });
  await new Promise((r) => backend.listen(0, '127.0.0.1', r));
  serverUrl = `http://127.0.0.1:${backend.address().port}`;

  local = await startLocalServer({ webRoot, getServerUrl: () => serverUrl, port: 0 });
});

after(() => {
  local.close();
  backend.close();
});

const port = () => local.address().port;

test('serves index.html and static files', async () => {
  const res = await fetch(`${LOCAL}${port()}/`);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), '<html>app</html>');
  const js = await fetch(`${LOCAL}${port()}/main-ABCDEFGH.js`);
  assert.match(js.headers.get('content-type'), /javascript/);
  assert.match(js.headers.get('cache-control'), /immutable/);
});

test('falls back to index.html for Angular routes, 404 for missing files', async () => {
  const route = await fetch(`${LOCAL}${port()}/pedidos/123`);
  assert.equal(await route.text(), '<html>app</html>');
  const missing = await fetch(`${LOCAL}${port()}/nope.js`);
  assert.equal(missing.status, 404);
});

test('does not serve files outside the web root', async () => {
  const res = await new Promise((resolve) => {
    http.get({ host: '127.0.0.1', port: port(), path: '/..%2f..%2fetc%2fpasswd' }, resolve);
  });
  assert.notEqual(res.statusCode, 200);
});

test('forwards /api to the central server', async () => {
  const res = await fetch(`${LOCAL}${port()}/api/products?page=0`, { method: 'POST', body: '{}' });
  const body = await res.json();
  assert.equal(body.path, '/api/products?page=0');
  assert.equal(body.method, 'POST');
});

test('presents proxied requests with the central server origin (CORS)', async () => {
  const res = await fetch(`${LOCAL}${port()}/api/auth/login`, {
    method: 'POST',
    headers: { Origin: `${LOCAL}${port()}`, 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal((await res.json()).origin, serverUrl);
});

test('unreachable server surfaces as a network error (status 0 in the app)', async () => {
  const previous = serverUrl;
  serverUrl = 'http://127.0.0.1:1';
  try {
    await assert.rejects(fetch(`${LOCAL}${port()}/api/orders`));
  } finally {
    serverUrl = previous;
  }
});

test('normalizes the server URL typed by the user', () => {
  assert.equal(normalizeServerUrl('192.168.1.10'), 'http://192.168.1.10');
  assert.equal(normalizeServerUrl(' https://erp.empresa.com/login '), 'https://erp.empresa.com');
  assert.equal(normalizeServerUrl('ftp://x'), null);
  assert.equal(normalizeServerUrl(''), null);
});
