# Phoenix Command Center Dashboard Server

Production-ready HTTP server for the Phoenix Command Center dashboard.

## Features

✅ **Zero Dependencies** - Uses only Node.js built-in modules (http, fs, path)  
✅ **CORS Enabled** - Full cross-origin support  
✅ **Security Headers** - X-Content-Type-Options, X-Frame-Options, directory traversal protection  
✅ **Production Logging** - Timestamped JSON logs with request details  
✅ **Error Handling** - Graceful 404s, 500s, and server errors  
✅ **Graceful Shutdown** - SIGTERM/SIGINT handling  
✅ **MIME Types** - Proper content-type detection for common file types  
✅ **Caching** - 1-hour cache headers for static assets  

## Usage

### Start the server:
```bash
node server.js
```

### Start in background:
```bash
node server.js &
```

### With PM2 (recommended for production):
```bash
pm2 start server.js --name phoenix-dashboard
pm2 save
pm2 startup
```

## Configuration

- **Port:** 8080 (change PORT constant in server.js)
- **Root Directory:** Current directory (automatically uses __dirname)
- **Binding:** 0.0.0.0 (accessible from all interfaces)

## Endpoints

- `GET /` → serves index.html
- `GET /<file>` → serves static file from canvas/ directory
- `OPTIONS *` → CORS preflight

## Security

- Directory traversal protection (blocks ../ in paths)
- Security headers (nosniff, frame options)
- Safe path normalization
- IP logging for all requests

## Access

Once running, access the dashboard at:
- Local: http://localhost:8080/
- Network: http://<server-ip>:8080/

## Logs

All requests are logged with:
- Timestamp (ISO 8601)
- Log level (INFO/WARN/ERROR)
- Method, path, duration
- File size and content type
- Client IP address
