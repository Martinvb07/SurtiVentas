// Local web server for the desktop app.
//
// Serves the bundled Angular build from 127.0.0.1 and forwards /api and the
// /ws WebSocket to the central SurtiVentas server. Because the Angular app
// only uses relative URLs ('/api', '/ws' on window.location.host), it runs
// here unchanged, exactly as it does behind nginx on the web.
//
// When the central server cannot be reached, the request's connection is
// dropped instead of answering 502: the browser then reports a network error
// (HttpErrorResponse status 0), which is what the offline order outbox looks
// for to queue orders and send them once the connection comes back.
const http = require('http');
const fs = require('fs');
const path = require('path');
const httpProxy = require('http-proxy');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
};

function isProxied(url) {
  return url === '/api' || url.startsWith('/api/') || url.startsWith('/api?')
    || url === '/ws' || url.startsWith('/ws/') || url.startsWith('/ws?');
}

/**
 * @param {object} options
 * @param {string} options.webRoot  folder with the Angular build (index.html)
 * @param {() => string|null} options.getServerUrl  current central server origin
 * @param {number} options.port  fixed port, so the origin (and its offline data) stays stable
 * @returns {Promise<http.Server>}
 */
function startLocalServer({ webRoot, getServerUrl, port, host = '127.0.0.1' }) {
  const root = path.resolve(webRoot);
  const proxy = httpProxy.createProxyServer({ changeOrigin: true, ws: true, xfwd: true });

  // The app runs on http://127.0.0.1:<port>, an origin the backend's CORS
  // allow-list (and the STOMP endpoint's origin check) knows nothing about.
  // Requests are same-origin from the app's point of view, so present them
  // to the central server as coming from its own origin.
  const rewriteOrigin = (proxyReq) => {
    const target = getServerUrl();
    if (target && proxyReq.getHeader('origin')) proxyReq.setHeader('origin', target);
    proxyReq.removeHeader('referer');
  };
  proxy.on('proxyReq', rewriteOrigin);
  proxy.on('proxyReqWs', rewriteOrigin);

  proxy.on('error', (_err, _req, resOrSocket) => {
    // Drop the connection so the app sees "no connection" (status 0).
    if (resOrSocket && typeof resOrSocket.destroy === 'function') resOrSocket.destroy();
    else if (resOrSocket && resOrSocket.socket) resOrSocket.socket.destroy();
  });

  const server = http.createServer((req, res) => {
    const url = req.url || '/';
    if (isProxied(url)) {
      const target = getServerUrl();
      if (!target) return req.socket.destroy();
      return proxy.web(req, res, { target });
    }
    serveStatic(root, url, req, res);
  });

  server.on('upgrade', (req, socket, head) => {
    const target = getServerUrl();
    if (!target || !isProxied(req.url || '')) return socket.destroy();
    proxy.ws(req, socket, head, { target });
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve(server));
  });
}

function serveStatic(root, url, req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    return res.end();
  }
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400);
    return res.end();
  }
  let file = path.resolve(root, '.' + pathname);
  // Never serve anything outside the web root.
  if (file !== root && !file.startsWith(root + path.sep)) {
    res.writeHead(403);
    return res.end();
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    // Angular routes (e.g. /pedidos/123) fall back to index.html; missing
    // files with an extension are real 404s.
    if (path.extname(pathname)) {
      res.writeHead(404);
      return res.end();
    }
    file = path.join(root, 'index.html');
  }
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const headers = { 'Content-Type': type };
  // Hashed bundles can be cached forever; index.html and the service worker must not.
  const base = path.basename(file);
  headers['Cache-Control'] = /[-.][0-9a-z]{8,}\.(js|css|mjs)$/i.test(base) ? 'public, max-age=31536000, immutable' : 'no-cache';
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

module.exports = { startLocalServer, isProxied };
