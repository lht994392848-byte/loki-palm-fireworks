import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Relative base so the build works on GitHub Pages project sites and local preview.
export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    host: true,
  },
  build: {
    assetsInlineLimit: 4096,
  },
})
