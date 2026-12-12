import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    proxy: {
      '/api/lbkrs': {
        target: 'https://m-gl.lbkrs.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/lbkrs/, ''),
        headers: { 'Accept-Language': '' },
      },
      '/api/feargreed': {
        target: 'https://raw.githubusercontent.com/whit3rabbit/fear-greed-data/refs/heads/main',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/feargreed/, ''),
      },
    },
  },
})
