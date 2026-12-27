import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const upstream = { target: process.env.API_PROXY_TARGET || 'http://127.0.0.1:4310', changeOrigin: false };
const proxy = { '/api': upstream, '/mcp': upstream, '/.well-known/oauth-protected-resource': upstream };
export default defineConfig({ plugins: [react()], server: { proxy }, preview: { proxy }, build: { outDir: 'dist' } });
