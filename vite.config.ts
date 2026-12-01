import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

export default defineConfig({
  plugins: [react()],
  // @iarna/toml uses global.Date; browsers expose it through globalThis.
  define: { global: 'globalThis' },
  resolve: {
    alias: [
      { find: '@', replacement: path.resolve(__dirname, './src') },
    ],
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
  preview: {
    port: 4173,
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const locale = /\/src\/i18n\/messages\/(?:[^/]+-additions\/)?([a-z]+)\.json$/.exec(id)?.[1]
          if (locale && locale !== 'en') return `messages-${locale}`
        },
      },
    },
  },
})
