import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/__\/auth\//],
      },
      manifest: {
        name: 'Purin Study',
        short_name: 'Purin Study',
        description:
          'Local-first active-recall and spaced-repetition study companion.',
        start_url: '/',
        display: 'standalone',
        theme_color: '#FFF9E6',
        background_color: '#FFF9E6',
        icons: [
          {
            src: '/favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    target: 'es2022',
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-firebase',
              test: /[\\/]node_modules[\\/](?:firebase|@firebase)[\\/]/,
            },
            {
              name: 'vendor-parsers',
              test: /[\\/]node_modules[\\/](?:pdfjs-dist|mammoth|jszip)[\\/]/,
            },
            {
              name: 'vendor-genai',
              test: /[\\/]node_modules[\\/]@google[\\/]genai[\\/]/,
            },
          ],
        },
      },
    },
  },
})
