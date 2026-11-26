import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' — сборка работает в любой папке: на GitHub Pages и на обычном хостинге
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 5190 },
  build: { assetsInlineLimit: 0 },
})
