import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// /api se reenvía al servidor de correo (server/index.js)
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://localhost:3001' } },
})
