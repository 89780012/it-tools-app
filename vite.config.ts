import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { existsSync } from 'node:fs'
import path from 'node:path'

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'prerendered-preview-routes',
      configurePreviewServer(server) {
        const output = path.resolve(server.config.root, server.config.build.outDir)
        server.middlewares.use((request, _response, next) => {
          if (request.method === 'GET' || request.method === 'HEAD') {
            const url = new URL(request.url ?? '/', 'http://localhost')
            const route = url.pathname.replace(/\/$/, '')
            if (route && /^(?:\/[a-z]{2})?(?:\/changelog|\/tools\/[a-z0-9-]+)?$/.test(route)) {
              const file = `${route}/index.html`
              if (existsSync(path.join(output, file))) request.url = file + url.search
            }
          }
          next()
        })
      },
    },
  ],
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
            ?? /\/src\/i18n\/locale-bundles\/([a-z]+)\.ts$/.exec(id)?.[1]
          if (locale) return `messages-${locale}`
        },
      },
    },
  },
})
