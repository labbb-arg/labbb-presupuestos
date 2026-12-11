import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({mode}) => ({
  base: mode === 'commercial' ? '/' : './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: false,
      includeAssets: ['favicon.svg'],
      workbox: { globPatterns: ['**/*.{js,css,html,svg}'], navigateFallback: 'index.html' },
    }),
  ],
  server: { port: 5178, strictPort: true, ...(mode === 'commercial' ? { proxy: { '/api': 'http://127.0.0.1:8787' } } : {}) },
  preview: { port: 4178, strictPort: true, ...(mode === 'commercial' ? { proxy: { '/api': 'http://127.0.0.1:8787' } } : {}) },
}));
