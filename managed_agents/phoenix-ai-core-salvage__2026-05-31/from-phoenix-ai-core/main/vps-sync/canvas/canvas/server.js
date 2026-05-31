#!/usr/bin/env node
/**
 * Phoenix Command Center Dashboard Server
 * Production-ready static file server using Node.js built-in modules only
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 8080;
const ROOT_DIR = __dirname;

// MIME type mapping
const MIME_TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain',
  '.xml': 'application/xml'
};

// Logging utility
function log(level, message, data = {}) {
  const timestamp = new Date().toISOString();
  const logData = Object.keys(data).length ? ` ${JSON.stringify(data)}` : '';
  console.log(`[${timestamp}] ${level.toUpperCase()}: ${message}${logData}`);
}

// Security check - prevent directory traversal
function isSafePath(requestPath) {
  const normalized = path.normalize(requestPath);
  return !normalized.includes('..');
}

// Create HTTP server
const server = http.createServer((req, res) => {
  const startTime = Date.now();
  
  // Parse URL and remove query string
  const parsedUrl = new URL(req.url, `http://${req.headers.host}`);
  let pathname = parsedUrl.pathname;

  // Security check
  if (!isSafePath(pathname)) {
    log('warn', 'Directory traversal attempt blocked', { path: pathname, ip: req.socket.remoteAddress });
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('403 Forbidden');
    return;
  }

  // Default to index.html for root path
  if (pathname === '/') {
    pathname = '/index.html';
  }

  // Construct file path
  const filePath = path.join(ROOT_DIR, pathname);

  // Check if file exists
  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      const duration = Date.now() - startTime;
      log('info', '404 Not Found', { 
        method: req.method, 
        path: pathname, 
        duration: `${duration}ms`,
        ip: req.socket.remoteAddress 
      });
      
      res.writeHead(404, { 
        'Content-Type': 'text/html',
        'Access-Control-Allow-Origin': '*'
      });
      res.end('<h1>404 Not Found</h1>');
      return;
    }

    // Read and serve file
    fs.readFile(filePath, (err, data) => {
      if (err) {
        const duration = Date.now() - startTime;
        log('error', 'Error reading file', { 
          path: pathname, 
          error: err.message,
          duration: `${duration}ms`
        });
        
        res.writeHead(500, { 
          'Content-Type': 'text/plain',
          'Access-Control-Allow-Origin': '*'
        });
        res.end('500 Internal Server Error');
        return;
      }

      // Determine content type
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';

      // Send response with CORS headers
      const duration = Date.now() - startTime;
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': data.length,
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Cache-Control': 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'SAMEORIGIN'
      });
      res.end(data);

      log('info', 'File served', { 
        method: req.method,
        path: pathname,
        type: contentType,
        size: `${data.length} bytes`,
        duration: `${duration}ms`,
        ip: req.socket.remoteAddress
      });
    });
  });
});

// Handle preflight OPTIONS requests
server.on('request', (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400'
    });
    res.end();
  }
});

// Error handling
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    log('error', `Port ${PORT} is already in use`);
    process.exit(1);
  } else {
    log('error', 'Server error', { error: err.message, stack: err.stack });
    process.exit(1);
  }
});

// Graceful shutdown
function shutdown() {
  log('info', 'Shutting down server...');
  server.close(() => {
    log('info', 'Server shut down gracefully');
    process.exit(0);
  });

  // Force shutdown after 10 seconds
  setTimeout(() => {
    log('warn', 'Forcing shutdown');
    process.exit(1);
  }, 10000);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Start server
server.listen(PORT, '0.0.0.0', () => {
  log('info', `Phoenix Command Center Dashboard Server started`, {
    port: PORT,
    root: ROOT_DIR,
    pid: process.pid,
    node: process.version
  });
  console.log(`\n🚀 Server running at http://localhost:${PORT}/`);
  console.log(`📁 Serving files from: ${ROOT_DIR}`);
  console.log(`\nPress Ctrl+C to stop\n`);
});
