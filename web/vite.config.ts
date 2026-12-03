import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('error', (_err, _req, res) => {
            if ('writeHead' in res && !res.headersSent) {
              res.writeHead(503, { 'Content-Type': 'application/json' });
              res.end(
                JSON.stringify({
                  error: 'Backend server (port 3000) is starting or unreachable.',
                })
              );
            }
          });
        },
      },
      '/auth': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('error', (_err, _req, res) => {
            if ('writeHead' in res && !res.headersSent) {
              res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
              res.end(
                '<!doctype html><html><body style="font-family:sans-serif;background:#090d16;color:#e2e8f0;padding:40px;text-align:center"><h2>Backend Server Unavailable</h2><p>Start the full studio from root with <code>npm run dev</code> and try again.</p></body></html>'
              );
            }
          });
        },
      },
    },
  },
});
