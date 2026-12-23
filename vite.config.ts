import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

import { viteSitePlugin } from './scripts/vite-site-plugin.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue(), viteSitePlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    // Preserve the Vite 6 browser targets across the bundler upgrade.
    target: ['es2020', 'edge88', 'firefox78', 'chrome87', 'safari14'],
    manifest: true,
    rolldownOptions: {
      input: {
        index: fileURLToPath(new URL('./index.html', import.meta.url)),
        demo: fileURLToPath(new URL('./demo/index.html', import.meta.url)),
      },
    },
  },
})
