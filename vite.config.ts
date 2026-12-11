import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  root: 'site',
  base: '/CubeSolvingBot/',
  plugins: [react()],
  resolve: { preserveSymlinks: true },
  optimizeDeps: { include: ['@cubesolvingbot/solver-engine'] },
  build: { outDir: '../dist', emptyOutDir: true },
  server: {
    fs: { allow: [fileURLToPath(new URL('.', import.meta.url))] },
  },
})
