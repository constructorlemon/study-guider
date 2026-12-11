'use strict';

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { URL } = require('node:url');
const { askAI, safeErrorMessage } = require('./askAI');

const projectRoot = path.join(__dirname, '..');
const publicRoot = path.join(projectRoot, 'public');
const port = Number(process.env.PORT || 4173);

const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(payload));
}

function readJsonBody(request, maxBytes = 100_000) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];

    request.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('That request is too large.'));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(new Error('Please send valid JSON.'));
      }
    });
    request.on('error', reject);
  });
}

function serveStatic(request, response, pathname) {
  const requestedPath = pathname === '/' ? '/index.html' : pathname;
  let filePath;
  try {
    filePath = path.resolve(publicRoot, '.' + decodeURIComponent(requestedPath));
  } catch {
    response.writeHead(400);
    response.end('Bad path');
    return;
  }

  const relativePath = path.relative(publicRoot, filePath);
  if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    response.writeHead(403);
    response.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      response.writeHead(error.code === 'ENOENT' ? 404 : 500);
      response.end(error.code === 'ENOENT' ? 'Not found' : 'Server error');
      return;
    }

    response.writeHead(200, {
      'Content-Type': contentTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    response.end(data);
  });
}

const server = http.createServer(async (request, response) => {
  const requestUrl = new URL(request.url, 'http://127.0.0.1');

  if (request.method === 'GET' && requestUrl.pathname === '/health') {
    sendJson(response, 200, { ok: true });
    return;
  }

  if (request.method === 'POST' && requestUrl.pathname === '/api/ask') {
    try {
      const body = await readJsonBody(request);
      const answer = await askAI(body.message);
      sendJson(response, 200, { answer });
    } catch (error) {
      sendJson(response, 502, { error: safeErrorMessage(error) });
    }
    return;
  }

  if (request.method === 'GET') {
    serveStatic(request, response, requestUrl.pathname);
    return;
  }

  response.writeHead(405, { Allow: 'GET, POST' });
  response.end('Method not allowed');
});

server.listen(port, '127.0.0.1', () => {
  console.log('Study Guider running at http://localhost:' + port);
});
